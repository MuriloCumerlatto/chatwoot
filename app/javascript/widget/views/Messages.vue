<script>
import { mapActions, mapGetters } from 'vuex';
import ChatFooter from '../components/ChatFooter.vue';
import ConversationWrap from '../components/ConversationWrap.vue';
import ConversationHome from '../components/ConversationHome.vue';

export default {
  components: { ChatFooter, ConversationWrap, ConversationHome },
  data() {
    return {
      initialized: false,
      navConsumed: false,
      _handlingNav: false,
    };
  },
  computed: {
    ...mapGetters({
      groupedMessages: 'conversation/getGroupedConversation',
      threads: 'conversation/getThreads',
      isFetchingList: 'conversation/getIsFetchingList',
      view: 'conversation/getView',
      activeConversationId: 'conversation/getActiveConversationId',
    }),
    effectiveView() {
      if (!this.initialized || this.isFetchingList) {
        return 'loading';
      }

      return this.view === 'home' ? 'home' : 'chat';
    },
  },
  watch: {
    '$route.query': {
      immediate: true,
      handler() {
        this.handleRouteNav();
      },
    },
    view: {
      immediate: false,
      async handler(newView, oldView) {
        if (newView === 'home' && oldView !== 'home') {
          try {
            await this.fetchThreads();
          } catch (e) {
            // ignore
          }
        }
      },
    },
  },
  async mounted() {
    this.$store.dispatch('conversation/setUserLastSeen');

    try {
      await this.fetchThreads();
    } catch (e) {
      // ignore
    }

    if (!this.view) {
      this.$store.commit('conversation/setView', 'home');
    }

    this.initialized = true;
  },
  methods: {
    ...mapActions('conversation', ['loadConversation', 'fetchThreads']),

    async handleRouteNav() {
      if (this._handlingNav) {
        return;
      }
      this._handlingNav = true;

      try {
        const q = this.$route?.query || {};
        const cameFromHome = q.cw_nav === '1';
        if (!cameFromHome) {
          this.initialized = true;
          return;
        }

        this.navConsumed = true;

        const action = q.action;
        const idFromQuery = q.id ? Number(q.id) : null;

        this.$store.commit('conversation/setView', 'chat');

        if (this.$route.query?.cw_nav) {
          this.$router.replace({ name: 'messages', query: {} });
        }

        if (action === 'select' && idFromQuery) {
          this.$store.commit('conversation/setActiveConversationId', idFromQuery);
          this.$store.commit('conversation/clearConversations');
          await this.loadConversation({ conversationId: idFromQuery });
          this.initialized = true;
          return;
        }

        this.$store.commit('conversation/setActiveConversationId', null);
        this.$store.commit('conversation/clearConversations');
        this.initialized = true;
      } finally {
        this._handlingNav = false;
      }
    },
    async startNew() {
      this.navConsumed = true;
      this.$router.replace({
        name: 'messages',
        query: { cw_nav: '1', action: 'new' },
      });
    },
    async selectConversation(thread) {
      const id = thread?.id;
      if (!id) return;

      this.navConsumed = true;
      this.$router.replace({
        name: 'messages',
        query: { cw_nav: '1', action: 'select', id: String(id) },
      });
    },
  },
};
</script>

<template>
  <div class="flex flex-col flex-1 h-full overflow-hidden rounded-b-lg bg-n-slate-2 dark:bg-n-solid-1">
    <div class="flex flex-1 overflow-hidden">
      <div v-if="effectiveView === 'loading'" class="flex flex-1 items-center justify-center">
        <div class="text-sm opacity-70">Carregando...</div>
      </div>
      <ConversationHome v-else-if="effectiveView === 'home'" :threads="threads" @new="startNew"
                        @select="selectConversation" />
      <div v-else class="flex flex-1 overflow-auto">
        <ConversationWrap :grouped-messages="groupedMessages" />
      </div>
    </div>
    <ChatFooter v-if="effectiveView === 'chat'" class="px-5" />
  </div>
</template>
