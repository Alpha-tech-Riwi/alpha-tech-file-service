import { Injectable, NotFoundException, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { File, FileType, FileCategory, FileStatus } from '../entities/file.entity';
import { ImageProcessingService } from '../utils/image-processing.service';
import { StorageService } from '../utils/storage.service';
import * as path from 'path';
import * as fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import * as mime from 'mime-types';

interface UploadFileDto {
  originalName: string;
  buffer: Buffer;
  mimeType: string;
  size: number;
  category: FileCategory;
  ownerId: string;
  entityId?: string;
  entityType?: string;
  description?: string;
  tags?: string[];
  isPublic?: boolean;
  expiresAt?: Date;
}

@Injectable()
export class FilesService {
  constructor(
    @InjectRepository(File)
    private fileRepository: Repository<File>,
    private imageProcessingService: ImageProcessingService,
    private storageService: StorageService,
  ) {}

  async uploadFile(uploadData: UploadFileDto): Promise<File> {
    try {
      // Generate unique filename
      const fileExtension = path.extname(uploadData.originalName);
      const fileName = `${uuidv4()}${fileExtension}`;
      const fileType = this.getFileType(uploadData.mimeType);
      
      // Create file record
      const file = this.fileRepository.create({
        originalName: uploadData.originalName,
        fileName,
        filePath: '', // Will be set after storage
        mimeType: uploadData.mimeType,
        size: uploadData.size,
        type: fileType,
        category: uploadData.category,
        status: FileStatus.UPLOADING,
        ownerId: uploadData.ownerId,
        entityId: uploadData.entityId,
        entityType: uploadData.entityType,
        description: uploadData.description,
        tags: uploadData.tags,
        isPublic: uploadData.isPublic || false,
        expiresAt: uploadData.expiresAt,
        metadata: {
          uploadedAt: new Date().toISOString(),
          originalSize: uploadData.size
        }
      });

      const savedFile = await this.fileRepository.save(file);

      // Store file
      const filePath = await this.storageService.storeFile(
        uploadData.buffer,
        fileName,
        uploadData.category
      );

      // Process image if needed
      let thumbnailPath: string | null = null;
      if (fileType === FileType.IMAGE) {
        savedFile.status = FileStatus.PROCESSING;
        await this.fileRepository.save(savedFile);

        try {
          // Generate thumbnail
          thumbnailPath = await this.imageProcessingService.generateThumbnail(
            uploadData.buffer,
            fileName,
            uploadData.category
          );

          // Get image dimensions
          const dimensions = await this.imageProcessingService.getImageDimensions(uploadData.buffer);
          savedFile.metadata = {
            ...savedFile.metadata,
            dimensions,
            hasThumb: true
          };
        } catch (error) {
          console.error('Image processing failed:', error);
          // Continue without thumbnail
        }
      }

      // Update file with paths and status
      savedFile.filePath = filePath;
      savedFile.thumbnailPath = thumbnailPath;
      savedFile.status = FileStatus.READY;
      savedFile.publicUrl = this.generatePublicUrl(savedFile);

      return this.fileRepository.save(savedFile);

    } catch (error) {
      console.error('File upload failed:', error);
      throw new InternalServerErrorException('File upload failed');
    }
  }

  async getFile(fileId: string, userId?: string): Promise<File> {
    const file = await this.fileRepository.findOne({
      where: { id: fileId }
    });

    if (!file) {
      throw new NotFoundException('File not found');
    }

    // Check access permissions
    if (!file.isPublic && file.ownerId !== userId) {
      throw new NotFoundException('File not found');
    }

    if (file.isExpired) {
      throw new NotFoundException('File has expired');
    }

    return file;
  }

  async getFilesByEntity(entityId: string, entityType: string, userId?: string): Promise<File[]> {
    const queryBuilder = this.fileRepository.createQueryBuilder('file')
      .where('file.entityId = :entityId', { entityId })
      .andWhere('file.entityType = :entityType', { entityType })
      .andWhere('file.status = :status', { status: FileStatus.READY });

    if (userId) {
      queryBuilder.andWhere('(file.isPublic = true OR file.ownerId = :userId)', { userId });
    } else {
      queryBuilder.andWhere('file.isPublic = true');
    }

    return queryBuilder
      .orderBy('file.createdAt', 'DESC')
      .getMany();
  }

  async getUserFiles(userId: string, category?: FileCategory, limit = 50): Promise<File[]> {
    const queryBuilder = this.fileRepository.createQueryBuilder('file')
      .where('file.ownerId = :userId', { userId })
      .andWhere('file.status = :status', { status: FileStatus.READY });

    if (category) {
      queryBuilder.andWhere('file.category = :category', { category });
    }

    return queryBuilder
      .orderBy('file.createdAt', 'DESC')
      .limit(limit)
      .getMany();
  }

  async deleteFile(fileId: string, userId: string): Promise<void> {
    const file = await this.fileRepository.findOne({
      where: { id: fileId, ownerId: userId }
    });

    if (!file) {
      throw new NotFoundException('File not found');
    }

    try {
      // Delete physical files
      await this.storageService.deleteFile(file.filePath);
      if (file.thumbnailPath) {
        await this.storageService.deleteFile(file.thumbnailPath);
      }

      // Mark as deleted
      file.status = FileStatus.DELETED;
      await this.fileRepository.save(file);

    } catch (error) {
      console.error('File deletion failed:', error);
      throw new InternalServerErrorException('File deletion failed');
    }
  }

  async getFileBuffer(fileId: string, userId?: string): Promise<Buffer> {
    const file = await this.getFile(fileId, userId);
    return this.storageService.getFileBuffer(file.filePath);
  }

  async getThumbnailBuffer(fileId: string, userId?: string): Promise<Buffer> {
    const file = await this.getFile(fileId, userId);
    
    if (!file.thumbnailPath) {
      throw new NotFoundException('Thumbnail not available');
    }

    return this.storageService.getFileBuffer(file.thumbnailPath);
  }

  async updateFileMetadata(fileId: string, userId: string, updateData: {
    description?: string;
    tags?: string[];
    isPublic?: boolean;
  }): Promise<File> {
    const file = await this.fileRepository.findOne({
      where: { id: fileId, ownerId: userId }
    });

    if (!file) {
      throw new NotFoundException('File not found');
    }

    Object.assign(file, updateData);
    return this.fileRepository.save(file);
  }

  async getStorageStats(userId: string): Promise<{
    totalFiles: number;
    totalSize: number;
    byCategory: Record<FileCategory, { count: number; size: number }>;
  }> {
    const files = await this.fileRepository.find({
      where: { ownerId: userId, status: FileStatus.READY }
    });

    const stats = {
      totalFiles: files.length,
      totalSize: files.reduce((sum, file) => sum + Number(file.size), 0),
      byCategory: {} as Record<FileCategory, { count: number; size: number }>
    };

    // Group by category
    Object.values(FileCategory).forEach(category => {
      const categoryFiles = files.filter(f => f.category === category);
      stats.byCategory[category] = {
        count: categoryFiles.length,
        size: categoryFiles.reduce((sum, file) => sum + Number(file.size), 0)
      };
    });

    return stats;
  }

  private getFileType(mimeType: string): FileType {
    if (mimeType.startsWith('image/')) return FileType.IMAGE;
    if (mimeType.startsWith('video/')) return FileType.VIDEO;
    if (mimeType.startsWith('audio/')) return FileType.AUDIO;
    if (mimeType.includes('pdf') || mimeType.includes('document') || mimeType.includes('text')) {
      return FileType.DOCUMENT;
    }
    return FileType.OTHER;
  }

  private generatePublicUrl(file: File): string {
    const baseUrl = process.env.FILE_SERVICE_URL || 'http://localhost:3006';
    return `${baseUrl}/api/v1/files/${file.id}/download`;
  }

  // Cleanup expired files (run as cron job)
  async cleanupExpiredFiles(): Promise<void> {
    const expiredFiles = await this.fileRepository.find({
      where: {
        status: FileStatus.READY,
        expiresAt: In([new Date()])
      }
    });

    for (const file of expiredFiles) {
      try {
        await this.deleteFile(file.id, file.ownerId);
      } catch (error) {
        console.error(`Failed to cleanup expired file ${file.id}:`, error);
      }
    }
  }
}