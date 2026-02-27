<script>
import FluentIcon from 'shared/components/FluentIcon/Index.vue';

export default {
  name: 'ConversationHome',
  components: {
    FluentIcon,
  },
  props: {
    threads: {
      type: Array,
      default: () => [],
    },
  },
  emits: ['new', 'select'],
  methods: {
    onNew(event) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      this.$emit('new');
    },
    onSelect(thread, event) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      this.$emit('select', thread);
    },
    formatDateFromThread(thread) {
      const ts =
        thread?.last_activity_at || thread?.created_at || thread?.updated_at || null;

      if (!ts) {
        return '';
      }

      let date;
      if (typeof ts === 'number') {
        date = new Date(ts < 10_000_000_000 ? ts * 1000 : ts);
      } else {
        const ms = Date.parse(ts);
        if (Number.isNaN(ms)) {
          return '';
        }
        date = new Date(ms);
      }

      return date.toLocaleDateString('pt-BR');
    },
    titleFromThread(thread) {
      return thread?.subject || thread?.title || `Ticket #${thread?.id ?? ''}`;
    },
  },
};
</script>

<template>
  <div class="flex flex-1 flex-col overflow-hidden p-5">
    <div class="h-full rounded-2xl bg-white dark:bg-n-solid-1 shadow-sm p-6 flex flex-col overflow-hidden">
      <div class="shrink-0">
        <div class="text-lg font-semibold text-n-slate-12 dark:text-n-slate-1">
          Estamos conectados
        </div>
        <div class="mt-1 text-sm text-n-slate-12 dark:text-n-slate-3 opacity-90">
          Normalmente responde em alguns minutos
        </div>
        <button type="button"
                class="mt-1 inline-flex items-center text-md gap-1 font-semibold text-n-brand hover:underline"
                @click.stop.prevent="onNew">
          <span>Iniciar Novo Atendimento</span>
          <FluentIcon icon="chevron-right" size="18" class="text-n-brand" style="margin-top: 1px;" />
        </button>
        <div class="mt-4 text-lg font-semibold text-n-slate-12 dark:text-n-slate-1">
          Continuar atendimento
        </div>
      </div>
      <div class="mt-2 flex-1 min-h-0 overflow-y-auto pr-1">
        <div class="flex flex-col gap-3">
          <button v-for="thread in threads" :key="thread.id" type="button"
                  class="w-full rounded-xl border border-n-slate-4 dark:border-n-solid-2 bg-white dark:bg-n-solid-1 px-4 py-3 text-left hover:bg-n-slate-2 dark:hover:bg-n-solid-2"
                  @click.stop.prevent="onSelect(thread, $event)">
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="truncate text-sm font-medium text-n-slate-12 dark:text-n-slate-1">
                  {{ titleFromThread(thread) }}
                </div>
                <div class="mt-1 text-xs text-n-slate-11 dark:text-n-slate-3 opacity-80">
                  Ticket #{{ thread.id }}
                  <span v-if="formatDateFromThread(thread)">
                                        · {{ formatDateFromThread(thread) }}
                                    </span>
                </div>
              </div>
              <div class="text-n-slate-11 dark:text-n-slate-3 opacity-70">
                <FluentIcon icon="chevron-right" size="16" class="text-n-slate-12" />
              </div>
            </div>
          </button>
          <div v-if="!threads.length" class="text-sm text-n-slate-11 dark:text-n-slate-3 opacity-80">
            Nenhum atendimento anterior encontrado.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
