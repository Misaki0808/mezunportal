import type { ConversationSummary, ConversationThread, MessageItem } from '@/contracts/messaging';

export const testMessage = (over: Partial<MessageItem> = {}): MessageItem => ({
  id: 'message-1',
  position: 1,
  mine: false,
  body: 'Merhaba',
  deleted: false,
  senderRemoved: false,
  createdAt: '2030-06-17T10:00:00.000Z',
  ...over,
});
export const testThread = (over: Partial<ConversationThread> = {}): ConversationThread => ({
  id: 'conversation-1',
  view: 'ACTIVE',
  counterpart: { userId: 'peer', name: 'Örnek Kişi', removed: false },
  messages: [testMessage()],
  lastPosition: 1,
  deletedPositions: [],
  deletionCursor: null,
  canSend: true,
  sendBlockedReason: null,
  ...over,
});
export const testConversation = (over: Partial<ConversationSummary> = {}): ConversationSummary => ({
  id: 'conversation-1',
  view: 'ACTIVE',
  counterpart: { userId: 'peer', name: 'Örnek Kişi', removed: false },
  lastPreview: 'Merhaba',
  lastDeleted: false,
  lastMine: false,
  lastAt: '2030-06-17T10:00:00.000Z',
  unread: 2,
  ...over,
});
