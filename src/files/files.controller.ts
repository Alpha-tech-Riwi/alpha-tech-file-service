import { 
  Controller, 
  Post, 
  Get, 
  Delete, 
  Patch,
  Param, 
  Query,
  Body,
  UseInterceptors, 
  UploadedFile, 
  Res, 
  HttpStatus,
  BadRequestException,
  ParseUUIDPipe
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { FilesService } from './files.service';
import { FileCategory } from '../entities/file.entity';
import { UploadFileDto, UpdateFileDto } from '../dto/file.dto';

@Controller('files')
export class FilesController {
  constructor(private filesService: FilesService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB limit
    },
    fileFilter: (req, file, callback) => {
      // Allow images, documents, and videos
      const allowedMimes = [
        'image/jpeg', 'image/png', 'image/gif', 'image/webp',
        'application/pdf', 'text/plain', 'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'video/mp4', 'video/mpeg', 'video/quicktime'
      ];
      
      if (allowedMimes.includes(file.mimetype)) {
        callback(null, true);
      } else {
        callback(new BadRequestException('File type not allowed'), false);
      }
    }
  }))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() uploadDto: UploadFileDto
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    const uploadedFile = await this.filesService.uploadFile({
      originalName: file.originalname,
      buffer: file.buffer,
      mimeType: file.mimetype,
      size: file.size,
      category: uploadDto.category,
      ownerId: uploadDto.ownerId,
      entityId: uploadDto.entityId,
      entityType: uploadDto.entityType,
      description: uploadDto.description,
      tags: uploadDto.tags,
      isPublic: uploadDto.isPublic,
      expiresAt: uploadDto.expiresAt ? new Date(uploadDto.expiresAt) : undefined
    });

    return {
      statusCode: HttpStatus.CREATED,
      message: 'File uploaded successfully',
      data: {
        file: {
          id: uploadedFile.id,
          originalName: uploadedFile.originalName,
          fileName: uploadedFile.fileName,
          mimeType: uploadedFile.mimeType,
          size: uploadedFile.size,
          type: uploadedFile.type,
          category: uploadedFile.category,
          publicUrl: uploadedFile.publicUrl,
          thumbnailUrl: uploadedFile.thumbnailPath ? 
            `${process.env.FILE_SERVICE_URL || 'http://localhost:3006'}/api/v1/files/${uploadedFile.id}/thumbnail` : null,
          metadata: uploadedFile.metadata,
          createdAt: uploadedFile.createdAt
        }
      }
    };
  }

  @Get(':id')
  async getFileInfo(
    @Param('id', ParseUUIDPipe) fileId: string,
    @Query('userId') userId?: string
  ) {
    const file = await this.filesService.getFile(fileId, userId);
    
    return {
      statusCode: HttpStatus.OK,
      data: {
        file: {
          id: file.id,
          originalName: file.originalName,
          mimeType: file.mimeType,
          size: file.size,
          type: file.type,
          category: file.category,
          publicUrl: file.publicUrl,
          thumbnailUrl: file.thumbnailPath ? 
            `${process.env.FILE_SERVICE_URL || 'http://localhost:3006'}/api/v1/files/${file.id}/thumbnail` : null,
          metadata: file.metadata,
          description: file.description,
          tags: file.tags,
          isPublic: file.isPublic,
          createdAt: file.createdAt
        }
      }
    };
  }

  @Get(':id/download')
  async downloadFile(
    @Param('id', ParseUUIDPipe) fileId: string,
    @Query('userId') userId: string,
    @Res() res: Response
  ) {
    const file = await this.filesService.getFile(fileId, userId);
    const buffer = await this.filesService.getFileBuffer(fileId, userId);

    res.set({
      'Content-Type': file.mimeType,
      'Content-Disposition': `attachment; filename="${file.originalName}"`,
      'Content-Length': file.size.toString(),
    });

    res.send(buffer);
  }

  @Get(':id/thumbnail')
  async getThumbnail(
    @Param('id', ParseUUIDPipe) fileId: string,
    @Query('userId') userId: string,
    @Res() res: Response
  ) {
    const buffer = await this.filesService.getThumbnailBuffer(fileId, userId);

    res.set({
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000', // 1 year cache
    });

    res.send(buffer);
  }

  @Get('entity/:entityId')
  async getEntityFiles(
    @Param('entityId') entityId: string,
    @Query('entityType') entityType: string,
    @Query('userId') userId?: string
  ) {
    const files = await this.filesService.getFilesByEntity(entityId, entityType, userId);
    
    return {
      statusCode: HttpStatus.OK,
      data: {
        files: files.map(file => ({
          id: file.id,
          originalName: file.originalName,
          mimeType: file.mimeType,
          size: file.size,
          type: file.type,
          category: file.category,
          publicUrl: file.publicUrl,
          thumbnailUrl: file.thumbnailPath ? 
            `${process.env.FILE_SERVICE_URL || 'http://localhost:3006'}/api/v1/files/${file.id}/thumbnail` : null,
          description: file.description,
          tags: file.tags,
          createdAt: file.createdAt
        }))
      }
    };
  }

  @Get('user/:userId')
  async getUserFiles(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Query('category') category?: FileCategory,
    @Query('limit') limit?: number
  ) {
    const files = await this.filesService.getUserFiles(userId, category, limit);
    
    return {
      statusCode: HttpStatus.OK,
      data: {
        files: files.map(file => ({
          id: file.id,
          originalName: file.originalName,
          mimeType: file.mimeType,
          size: file.size,
          type: file.type,
          category: file.category,
          publicUrl: file.publicUrl,
          thumbnailUrl: file.thumbnailPath ? 
            `${process.env.FILE_SERVICE_URL || 'http://localhost:3006'}/api/v1/files/${file.id}/thumbnail` : null,
          description: file.description,
          tags: file.tags,
          createdAt: file.createdAt
        }))
      }
    };
  }

  @Patch(':id')
  async updateFile(
    @Param('id', ParseUUIDPipe) fileId: string,
    @Body() updateDto: UpdateFileDto
  ) {
    const file = await this.filesService.updateFileMetadata(fileId, updateDto.userId, {
      description: updateDto.description,
      tags: updateDto.tags,
      isPublic: updateDto.isPublic
    });

    return {
      statusCode: HttpStatus.OK,
      message: 'File updated successfully',
      data: { file }
    };
  }

  @Delete(':id')
  async deleteFile(
    @Param('id', ParseUUIDPipe) fileId: string,
    @Query('userId', ParseUUIDPipe) userId: string
  ) {
    await this.filesService.deleteFile(fileId, userId);
    
    return {
      statusCode: HttpStatus.OK,
      message: 'File deleted successfully'
    };
  }

  @Get('user/:userId/stats')
  async getStorageStats(@Param('userId', ParseUUIDPipe) userId: string) {
    const stats = await this.filesService.getStorageStats(userId);
    
    return {
      statusCode: HttpStatus.OK,
      data: { stats }
    };
  }
}