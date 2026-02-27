import {
  createConversationAPI,
  sendMessageAPI,
  getMessagesAPI,
  getConversationAPI,
  sendAttachmentAPI,
  toggleTyping,
  setUserLastSeenAt,
  toggleStatus,
  setCustomAttributes,
  deleteCustomAttribute,
} from 'widget/api/conversation';

import { ON_CONVERSATION_CREATED } from 'widget/constants/widgetBusEvents';
import { MESSAGE_TYPE } from 'widget/helpers/constants';
import { createTemporaryMessage, getNonDeletedMessages } from './helpers';
import { emitter } from 'shared/helpers/mitt';

const normalizeMessage = message => {
  return {
    ...message,
    created_at: toUnixSeconds(message.created_at),
    updated_at: toUnixSeconds(message.updated_at),
    message_type: normalizeMessageType(message.message_type),
  };
};

const normalizeMessageType = value => {
  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'string') {
    const v = value.toLowerCase();
    if (v === 'incoming') {
      return MESSAGE_TYPE.INCOMING;
    }
    if (v === 'outgoing') {
      return MESSAGE_TYPE.OUTGOING;
    }
  }

  return value;
};

const toUnixSeconds = value => {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    const ms = Date.parse(value);

    return Number.isNaN(ms) ? value : Math.floor(ms / 1000);
  }

  return value;
};

const extractConversationId = data => {
  const d = data?.payload ?? data;
  const conv = d?.conversation || d?.payload?.conversation || d?.payload || d;

  return conv?.id || d?.conversation_id || d?.conversationId || d?.id || null;
};

const normalizeCreateConversationParams = params => {
  const safe = params || {};
  let msg = safe.message;

  if (typeof msg === 'string') {
    // ok
  } else if (msg && typeof msg === 'object') {
    // someone passed { content, reply_to } by mistake
    msg = typeof msg.content === 'string' ? msg.content : '';
  } else {
    msg = '';
  }

  return {
    ...safe,
    message: msg,
  };
};

const ensureConversationId = async ({ commit, dispatch }, baseParams = {}) => {
  const normalized = normalizeCreateConversationParams({
    ...baseParams,
    message: '',
  });

  const { data } = await createConversationAPI(normalized);
  const conversationId = extractConversationId(data);

  if (conversationId) {
    commit('setActiveConversationId', conversationId);
    commit('clearConversations');
    commit('setConversationUIFlag', { allMessagesLoaded: false });
    dispatch('conversationAttributes/getAttributes', {}, { root: true });
    emitter.emit(ON_CONVERSATION_CREATED);
  }

  return conversationId;
};

const safeArray = v => (Array.isArray(v) ? v : []);

export const actions = {
  fetchThreads: async ({ commit }) => {
    try {
      const { data } = await getConversationAPI();
      const payload = data?.payload ?? data;

      let threads = [];

      if (Array.isArray(payload)) {
        threads = payload.filter(t => t && t.id);
      } else if (payload && payload.id) {
        threads = [payload];
      } else {
        threads = [];
      }

      commit('setThreads', threads);

      if (!threads.length) {
        commit('setActiveConversationId', null);
      }
    } catch (error) {
      commit('setThreads', []);
      commit('setActiveConversationId', null);
    }
  },
  createConversation: async ({ commit, dispatch }, params) => {
    commit('setConversationUIFlag', { isCreating: true });

    try {
      const normalizedParams = normalizeCreateConversationParams(params);
      const { data } = await createConversationAPI(normalizedParams);

      const createdConversationId = extractConversationId(data);
      if (createdConversationId) {
        commit('setActiveConversationId', createdConversationId);
      }

      commit('clearConversations');
      commit('setConversationUIFlag', { allMessagesLoaded: false });

      const payload = data?.payload ?? data;
      const conv = payload?.conversation ?? payload;
      const messages = conv?.messages || payload?.messages || data?.messages || [];

      safeArray(messages).map(normalizeMessage).forEach(m => commit('pushMessageToConversation', m));

      dispatch('conversationAttributes/getAttributes', {}, { root: true });
      emitter.emit(ON_CONVERSATION_CREATED);
    } catch (error) {
      // Ignore
    } finally {
      commit('setConversationUIFlag', { isCreating: false });
    }
  },
  loadConversation: async ({ commit }, { conversationId } = {}) => {
    if (!conversationId) {
      return;
    }

    commit('setActiveConversationId', conversationId);
    commit('clearConversations');
    commit('setConversationUIFlag', { allMessagesLoaded: false });
    commit('setConversationListLoading', true);

    try {
      const response = await getMessagesAPI({ conversationId });

      const data = response?.data;
      const payload = data?.payload ?? data;
      const meta = data?.meta ?? {};

      const formattedMessages = safeArray(payload).map(normalizeMessage);

      if (meta?.contact_last_seen_at) {
        commit('conversation/setMetaUserLastSeenAt', meta.contact_last_seen_at, { root: true });
      }

      commit('setMessagesInConversation', formattedMessages);
    } finally {
      commit('setConversationListLoading', false);
    }
  },
  sendMessage: async ({ dispatch, getters, commit }, params) => {
    const { content, replyTo } = params || {};
    const safeContent = typeof content === 'string' ? content : '';

    const tempMessage = createTemporaryMessage({ content: safeContent, replyTo });
    commit('pushMessageToConversation', tempMessage);

    let conversationId = getters.getActiveConversationId;

    if (!conversationId) {
      conversationId = await ensureConversationId({ commit, dispatch });
      if (!conversationId) {
        commit('pushMessageToConversation', { ...tempMessage, status: 'failed' });
        return;
      }
    }

    await dispatch('sendMessageWithData', {
      ...tempMessage,
      content: safeContent,
      conversationId,
    });
  },
  sendMessageWithData: async ({ commit }, message) => {
    const { id, content, replyTo, meta = {}, conversationId } = message;

    commit('updateMessageMeta', { id, meta: { ...meta, error: '' } });

    try {
      const { data } = await sendMessageAPI({ conversationId, content, replyTo });

      commit('pushMessageToConversation', {
        ...normalizeMessage(data),
        status: 'sent',
      });
    } catch (error) {
      commit('pushMessageToConversation', { ...message, status: 'failed' });
      commit('updateMessageMeta', { id, meta: { ...meta, error: '' } });
    }
  },

  setLastMessageId: async ({ commit }) => {
    commit('setLastMessageId');
  },

  sendAttachment: async ({ commit, dispatch, getters }, params) => {
    let conversationId = getters.getActiveConversationId;
    if (!conversationId) {
      conversationId = await ensureConversationId({ commit, dispatch });
      if (!conversationId) {
        return;
      }
    }

    const {
      attachment: { thumbUrl, fileType } = {},
      meta = {},
    } = params || {};
    const attachment = {
      thumb_url: thumbUrl,
      data_url: thumbUrl,
      file_type: fileType,
      status: 'in_progress',
    };
    const tempMessage = createTemporaryMessage({
      attachments: [attachment],
      replyTo: params?.replyTo,
    });
    commit('pushMessageToConversation', tempMessage);
    try {
      const { data } = await sendAttachmentAPI({ conversationId, attachment: params.attachment, replyTo: params.replyTo || null });
      commit('updateAttachmentMessageStatus', {
        message: data,
        tempId: tempMessage.id,
      });
      commit('pushMessageToConversation', {
        ...normalizeMessage(data),
        status: 'sent',
      });
    } catch (error) {
      commit('pushMessageToConversation', { ...tempMessage, status: 'failed' });
      commit('updateMessageMeta', {
        id: tempMessage.id,
        meta: { ...meta, error: '' },
      });
    }
  },
  fetchOldConversations: async ({ commit }, { before } = {}) => {
    try {
      commit('setConversationListLoading', true);
      const res = await getMessagesAPI({ before });
      const data = res?.data ?? {};
      const payload = data?.payload ?? data ?? [];
      const meta = data?.meta ?? {};
      const lastSeen = meta.contact_last_seen_at || null;
      const formattedMessages = getNonDeletedMessages({ messages: safeArray(payload) }).map(normalizeMessage);
      if (lastSeen) {
        commit('conversation/setMetaUserLastSeenAt', lastSeen, { root: true });
      }

      commit('setMessagesInConversation', formattedMessages);
    } finally {
      commit('setConversationListLoading', false);
    }
  },

  syncLatestMessages: async ({ state, commit }) => {
    try {
      const { lastMessageId, conversations } = state;

      const res = await getMessagesAPI({ after: lastMessageId });
      const data = res?.data ?? {};
      const payload = data?.payload ?? data ?? [];
      const meta = data?.meta ?? {};
      const lastSeen = meta.contact_last_seen_at || null;
      const formattedMessages = getNonDeletedMessages({ messages: safeArray(payload) }).map(normalizeMessage);
      const missingMessages = formattedMessages.filter(m => conversations?.[m.id] === undefined);
      if (!missingMessages.length) {
        return;
      }

      missingMessages.forEach(m => {
        conversations[m.id] = m;
      });

      const updatedConversation = Object.fromEntries(Object.entries(conversations).sort((a, b) => a[1].created_at - b[1].created_at));

      if (lastSeen) {
        commit('conversation/setMetaUserLastSeenAt', lastSeen, { root: true });
      }

      commit('setMissingMessagesInConversation', updatedConversation);
    } catch (error) {
      // ignore
    }
  },

  clearConversations: ({ commit }) => {
    commit('clearConversations');
  },

  addOrUpdateMessage: async ({ commit }, data) => {
    const { id, content_attributes } = data;
    if (content_attributes && content_attributes.deleted) {
      commit('deleteMessage', id);
      return;
    }
    commit('pushMessageToConversation', normalizeMessage(data));
  },

  toggleAgentTyping({ commit }, data) {
    commit('toggleAgentTypingStatus', data);
  },

  toggleUserTyping: async (_, data) => {
    try {
      await toggleTyping(data);
    } catch (error) {
      // ignore
    }
  },

  setUserLastSeen: async ({ commit, getters: appGetters }) => {
    if (!appGetters.getConversationSize) {
      return;
    }

    const lastSeen = Date.now() / 1000;
    try {
      commit('setMetaUserLastSeenAt', lastSeen);
      await setUserLastSeenAt({ lastSeen });
    } catch (error) {
      // ignore
    }
  },

  resolveConversation: async () => {
    await toggleStatus();
  },

  setCustomAttributes: async (_, customAttributes = {}) => {
    try {
      await setCustomAttributes(customAttributes);
    } catch (error) {
      // ignore
    }
  },

  deleteCustomAttribute: async (_, customAttribute) => {
    try {
      await deleteCustomAttribute(customAttribute);
    } catch (error) {
      // ignore
    }
  },
};
