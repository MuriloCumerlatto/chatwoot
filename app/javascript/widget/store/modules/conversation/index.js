import { getters } from './getters';
import { actions } from './actions';
import { mutations } from './mutations';

const state = {
  conversations: {},
  threads: [],
  activeConversationId: null,
  meta: {
    userLastSeenAt: undefined,
  },
  uiFlags: {
    allMessagesLoaded: false,
    isFetchingList: false,
    isAgentTyping: false,
    isCreating: false,
    view: 'home'
  },
  lastMessageId: null,
};

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations,
};
