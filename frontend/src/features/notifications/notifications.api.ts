import { apiRequest } from '../../services/api-client';

export interface NotificationItem {
  id: number;
  userId: number;
  type: string;
  title: string;
  message: string;
  targetUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsFeedResponse {
  notifications: NotificationItem[];
  unreadCount: number;
  unread_count?: number;
}

export const notificationsApi = {
  list(limit = 30): Promise<NotificationsFeedResponse> {
    return apiRequest<NotificationsFeedResponse>('/notifications', {
      query: { limit },
    });
  },

  markRead(
    id: number,
  ): Promise<{ id: number; isRead: boolean; unreadCount: number }> {
    return apiRequest<{ id: number; isRead: boolean; unreadCount: number }>(
      `/notifications/${id}/read`,
      { method: 'PATCH' },
    );
  },

  markAllRead(): Promise<{ updatedCount: number; unreadCount: number }> {
    return apiRequest<{ updatedCount: number; unreadCount: number }>(
      '/notifications/read-all',
      { method: 'PATCH' },
    );
  },
};
