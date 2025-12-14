import { Injectable } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import { FileCategory } from '../entities/file.entity';

@Injectable()
export class StorageService {
  private readonly baseStoragePath = process.env.STORAGE_PATH || './storage';

  constructor() {
    this.ensureStorageDirectories();
  }

  async storeFile(buffer: Buffer, fileName: string, category: FileCategory): Promise<string> {
    const categoryPath = this.getCategoryPath(category);
    const filePath = path.join(categoryPath, fileName);
    
    await fs.writeFile(filePath, buffer);
    return filePath;
  }

  async getFileBuffer(filePath: string): Promise<Buffer> {
    return fs.readFile(filePath);
  }

  async deleteFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      // File might not exist, ignore error
      console.warn(`Failed to delete file ${filePath}:`, error.message);
    }
  }

  async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  private getCategoryPath(category: FileCategory): string {
    const categoryDir = path.join(this.baseStoragePath, category);
    return categoryDir;
  }

  private async ensureStorageDirectories(): Promise<void> {
    // Create base storage directory
    await this.ensureDirectory(this.baseStoragePath);
    
    // Create category directories
    for (const category of Object.values(FileCategory)) {
      const categoryPath = this.getCategoryPath(category);
      await this.ensureDirectory(categoryPath);
      
      // Create thumbnails subdirectory for each category
      const thumbPath = path.join(categoryPath, 'thumbnails');
      await this.ensureDirectory(thumbPath);
    }
  }

  private async ensureDirectory(dirPath: string): Promise<void> {
    try {
      await fs.access(dirPath);
    } catch {
      await fs.mkdir(dirPath, { recursive: true });
    }
  }

  getPublicPath(filePath: string): string {
    return path.relative(this.baseStoragePath, filePath);
  }

  getThumbnailPath(originalPath: string, fileName: string): string {
    const category = this.extractCategoryFromPath(originalPath);
    const thumbDir = path.join(this.getCategoryPath(category), 'thumbnails');
    const thumbFileName = `thumb_${fileName}`;
    return path.join(thumbDir, thumbFileName);
  }

  private extractCategoryFromPath(filePath: string): FileCategory {
    const relativePath = path.relative(this.baseStoragePath, filePath);
    const category = relativePath.split(path.sep)[0] as FileCategory;
    return category;
  }
}