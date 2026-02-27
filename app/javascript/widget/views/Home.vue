<script>
import { mapGetters, mapActions } from 'vuex';
import { useRouter } from 'vue-router';
import configMixin from 'widget/mixins/configMixin';
import ConversationHome from 'widget/components/ConversationHome.vue';

export default {
  name: 'Home',
  components: { ConversationHome },
  mixins: [configMixin],
  setup() {
    const router = useRouter();
    return { router };
  },
  computed: {
    ...mapGetters({
      threads: 'conversation/getThreads',
      isFetchingList: 'conversation/getIsFetchingList',
    }),
  },
  async mounted() {
    try {
      await this.fetchThreads();
    } catch (e) {
      // ignore
    }
  },
  methods: {
    ...mapActions('conversation', ['fetchThreads']),

    async startNew() {
      if (this.preChatFormEnabled) {
        return this.router.replace({ name: 'prechat-form' });
      }

      this.$store.commit('conversation/setView', 'chat');
      this.$store.commit('conversation/setActiveConversationId', null);
      this.$store.commit('conversation/clearConversations');

      return this.router.replace({
        name: 'messages',
        query: { cw_nav: '1', action: 'new' },
      });
    },
    async selectConversation(thread) {
      const id = thread?.id;
      if (!id) return;

      this.$store.commit('conversation/setView', 'chat');
      this.$store.commit('conversation/setActiveConversationId', id);
      this.$store.commit('conversation/clearConversations');

      return this.router.replace({
        name: 'messages',
        query: { cw_nav: '1', action: 'select', id: String(id) },
      });
    },
  },
};
</script>

<template>
  <div class="z-50 flex flex-col justify-end flex-1 w-full">
    <div class="flex flex-col flex-1 overflow-hidden">
      <div v-if="isFetchingList" class="flex flex-1 items-center justify-center">
        <div class="text-sm opacity-70">Carregando...</div>
      </div>
      <ConversationHome v-else :threads="threads" @new="startNew" @select="selectConversation" />
    </div>
  </div>
</template>
