import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum FileType {
  IMAGE = 'image',
  DOCUMENT = 'document',
  VIDEO = 'video',
  AUDIO = 'audio',
  OTHER = 'other'
}

export enum FileCategory {
  PET_PROFILE = 'pet_profile',
  MEDICAL_RECORD = 'medical_record',
  QR_CODE = 'qr_code',
  USER_AVATAR = 'user_avatar',
  VETERINARY_DOCUMENT = 'veterinary_document',
  COLLAR_PHOTO = 'collar_photo',
  FOUND_PET_REPORT = 'found_pet_report'
}

export enum FileStatus {
  UPLOADING = 'uploading',
  PROCESSING = 'processing',
  READY = 'ready',
  FAILED = 'failed',
  DELETED = 'deleted'
}

@Entity('files')
@Index(['category'])
@Index(['status'])
@Index(['createdAt'])
export class File {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  originalName: string;

  @Column()
  fileName: string;

  @Column()
  filePath: string;

  @Column()
  mimeType: string;

  @Column('bigint')
  size: number;

  @Column({
    type: 'enum',
    enum: FileType
  })
  type: FileType;

  @Column({
    type: 'enum',
    enum: FileCategory
  })
  category: FileCategory;

  @Column({
    type: 'enum',
    enum: FileStatus,
    default: FileStatus.UPLOADING
  })
  status: FileStatus;

  @Column()
  @Index()
  ownerId: string; // User who uploaded the file

  @Column({ nullable: true })
  @Index()
  entityId: string; // Related entity (petId, medicalRecordId, etc.)

  @Column({ nullable: true })
  entityType: string; // Type of related entity

  @Column('jsonb', { nullable: true })
  metadata: any; // Store additional file info (dimensions, duration, etc.)

  @Column({ nullable: true })
  thumbnailPath: string; // For images/videos

  @Column({ nullable: true })
  publicUrl: string; // CDN or public access URL

  @Column({ default: false })
  isPublic: boolean;

  @Column({ nullable: true })
  expiresAt: Date; // For temporary files

  @Column('text', { nullable: true })
  description: string;

  @Column('text', { array: true, nullable: true })
  tags: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Virtual properties
  get isExpired(): boolean {
    return this.expiresAt ? new Date() > this.expiresAt : false;
  }

  get isImage(): boolean {
    return this.type === FileType.IMAGE;
  }

  get isDocument(): boolean {
    return this.type === FileType.DOCUMENT;
  }
}