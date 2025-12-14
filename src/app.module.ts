import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { ScheduleModule } from '@nestjs/schedule';

import { FilesModule } from './files/files.module';
import { File } from './entities/file.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'postgres',
      port: parseInt(process.env.DB_PORT) || 5432,
      username: process.env.DB_USERNAME || 'alpha_user',
      password: process.env.DB_PASSWORD || 'alpha123',
      database: process.env.DB_NAME || 'files_db',
      entities: [File],
      synchronize: process.env.NODE_ENV === 'development',
      logging: process.env.NODE_ENV === 'development',
    }),
    CacheModule.register({
      isGlobal: true,
      ttl: 300,
      max: 1000,
    }),
    ScheduleModule.forRoot(),
    FilesModule,
  ],
})
export class AppModule {}