import { Injectable } from '@nestjs/common';
import * as sharp from 'sharp';
import * as path from 'path';
import { StorageService } from './storage.service';
import { FileCategory } from '../entities/file.entity';

interface ImageDimensions {
  width: number;
  height: number;
}

@Injectable()
export class ImageProcessingService {
  constructor(private storageService: StorageService) {}

  async generateThumbnail(
    imageBuffer: Buffer,
    originalFileName: string,
    category: FileCategory,
    maxWidth = 300,
    maxHeight = 300
  ): Promise<string> {
    try {
      // Generate thumbnail
      const thumbnailBuffer = await sharp(imageBuffer)
        .resize(maxWidth, maxHeight, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({ quality: 80 })
        .toBuffer();

      // Generate thumbnail filename
      const ext = path.extname(originalFileName);
      const baseName = path.basename(originalFileName, ext);
      const thumbnailFileName = `${baseName}_thumb.jpg`;

      // Store thumbnail
      const thumbnailPath = this.storageService.getThumbnailPath('', thumbnailFileName);
      await this.storageService.storeFile(thumbnailBuffer, thumbnailFileName, category);

      return thumbnailPath;
    } catch (error) {
      console.error('Thumbnail generation failed:', error);
      throw error;
    }
  }

  async getImageDimensions(imageBuffer: Buffer): Promise<ImageDimensions> {
    try {
      const metadata = await sharp(imageBuffer).metadata();
      return {
        width: metadata.width || 0,
        height: metadata.height || 0
      };
    } catch (error) {
      console.error('Failed to get image dimensions:', error);
      return { width: 0, height: 0 };
    }
  }

  async optimizeImage(
    imageBuffer: Buffer,
    options: {
      maxWidth?: number;
      maxHeight?: number;
      quality?: number;
      format?: 'jpeg' | 'png' | 'webp';
    } = {}
  ): Promise<Buffer> {
    const {
      maxWidth = 1920,
      maxHeight = 1080,
      quality = 85,
      format = 'jpeg'
    } = options;

    try {
      let pipeline = sharp(imageBuffer);

      // Resize if needed
      const metadata = await pipeline.metadata();
      if (metadata.width && metadata.height) {
        if (metadata.width > maxWidth || metadata.height > maxHeight) {
          pipeline = pipeline.resize(maxWidth, maxHeight, {
            fit: 'inside',
            withoutEnlargement: true
          });
        }
      }

      // Apply format and quality
      switch (format) {
        case 'jpeg':
          pipeline = pipeline.jpeg({ quality });
          break;
        case 'png':
          pipeline = pipeline.png({ quality });
          break;
        case 'webp':
          pipeline = pipeline.webp({ quality });
          break;
      }

      return pipeline.toBuffer();
    } catch (error) {
      console.error('Image optimization failed:', error);
      throw error;
    }
  }

  async generateMultipleSizes(
    imageBuffer: Buffer,
    originalFileName: string,
    category: FileCategory
  ): Promise<{
    thumbnail: string;
    medium: string;
    large: string;
  }> {
    const ext = path.extname(originalFileName);
    const baseName = path.basename(originalFileName, ext);

    try {
      // Generate different sizes
      const [thumbnailBuffer, mediumBuffer, largeBuffer] = await Promise.all([
        this.optimizeImage(imageBuffer, { maxWidth: 300, maxHeight: 300, quality: 80 }),
        this.optimizeImage(imageBuffer, { maxWidth: 800, maxHeight: 600, quality: 85 }),
        this.optimizeImage(imageBuffer, { maxWidth: 1920, maxHeight: 1080, quality: 90 })
      ]);

      // Store all sizes
      const thumbnailFileName = `${baseName}_thumb.jpg`;
      const mediumFileName = `${baseName}_medium.jpg`;
      const largeFileName = `${baseName}_large.jpg`;

      const [thumbnailPath, mediumPath, largePath] = await Promise.all([
        this.storageService.storeFile(thumbnailBuffer, thumbnailFileName, category),
        this.storageService.storeFile(mediumBuffer, mediumFileName, category),
        this.storageService.storeFile(largeBuffer, largeFileName, category)
      ]);

      return {
        thumbnail: thumbnailPath,
        medium: mediumPath,
        large: largePath
      };
    } catch (error) {
      console.error('Multiple sizes generation failed:', error);
      throw error;
    }
  }

  async extractImageMetadata(imageBuffer: Buffer): Promise<{
    format: string;
    width: number;
    height: number;
    channels: number;
    density: number;
    hasAlpha: boolean;
    isAnimated: boolean;
  }> {
    try {
      const metadata = await sharp(imageBuffer).metadata();
      
      return {
        format: metadata.format || 'unknown',
        width: metadata.width || 0,
        height: metadata.height || 0,
        channels: metadata.channels || 0,
        density: metadata.density || 0,
        hasAlpha: metadata.hasAlpha || false,
        isAnimated: metadata.pages ? metadata.pages > 1 : false
      };
    } catch (error) {
      console.error('Failed to extract image metadata:', error);
      throw error;
    }
  }
}