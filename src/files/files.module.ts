import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { File } from '../entities/file.entity';
import { StorageService } from '../utils/storage.service';
import { ImageProcessingService } from '../utils/image-processing.service';

@Module({
  imports: [TypeOrmModule.forFeature([File])],
  controllers: [FilesController],
  providers: [FilesService, StorageService, ImageProcessingService],
  exports: [FilesService, StorageService, ImageProcessingService],
})
export class FilesModule {}