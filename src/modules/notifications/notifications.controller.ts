import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators';
import type { AuthenticatedUser } from '../../common/interfaces';
import {
  NotificationsFeedResponse,
  NotificationsService,
} from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  listMyNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
  ): Promise<NotificationsFeedResponse> {
    const parsedLimit = limit ? Number(limit) : 30;
    return this.notificationsService.getMyNotifications(
      user,
      Number.isFinite(parsedLimit) ? parsedLimit : 30,
    );
  }

  @Patch('read-all')
  markAllAsRead(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ updatedCount: number; unreadCount: number; unread_count: number }> {
    return this.notificationsService.markAllAsRead(user);
  }

  @Patch(':id/read')
  markAsRead(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ id: number; isRead: boolean; unreadCount: number; unread_count: number }> {
    return this.notificationsService.markAsRead(id, user);
  }
}
