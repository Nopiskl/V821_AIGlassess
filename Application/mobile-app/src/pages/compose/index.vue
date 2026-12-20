<script setup>
import { tr } from '../../services/i18n.js'
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppShell from '../../components/AppShell.vue'
import AppIcon from '../../components/AppIcon.vue'
import { state, device, usePairedPage, toast } from '../../services/device.js'
usePairedPage()
const kind = ref('note'),
  content = ref(''),
  problem = ref('')
const types = {
  note: {
    get title() {
      return tr('Sync notes')
    },
    get subtitle() {
      return tr('Write on your phone and read on your glasses.')
    },
    icon: 'note',
    get hint() {
      return tr('Write an idea, a list or a quick note…')
    },
    get button() {
      return tr('Sync to Notes')
    },
    get description() {
      return tr('Creates a text file in Notes on your glasses.')
    },
  },
  notify: {
    get title() {
      return tr('Send message')
    },
    get subtitle() {
      return tr('Send yourself a reminder.')
    },
    icon: 'message',
    get hint() {
      return tr('Type your reminder…')
    },
    get button() {
      return tr('Send reminder')
    },
    get description() {
      return tr('Shows your message on the glasses without reading phone notifications.')
    },
  },
  chat: {
    get title() {
      return tr('AI chat draft')
    },
    get subtitle() {
      return tr('Start with a question.')
    },
    icon: 'spark',
    get hint() {
      return tr('Ask the glasses assistant a question…')
    },
    get button() {
      return tr('Send chat draft')
    },
    get description() {
      return tr('Review the draft in AI Chat on your glasses and tap Send.')
    },
  },
  translate: {
    get title() {
      return tr('Translation draft')
    },
    get subtitle() {
      return tr('Prepare text for translation.')
    },
    icon: 'translate',
    get hint() {
      return tr('Enter text to translate…')
    },
    get button() {
      return tr('Send translation draft')
    },
    get description() {
      return tr('Review the draft in Translate on your glasses and tap Send.')
    },
  },
  navigate: {
    get title() {
      return tr('Directions')
    },
    get subtitle() {
      return tr('Send directions for your next turn.')
    },
    icon: 'compass',
    get hint() {
      return tr('In 200 m, turn right onto Beach Road.')
    },
    get button() {
      return tr('Send directions')
    },
    get description() {
      return tr('Sends text only. Maps, location and route planning are unavailable.')
    },
  },
}
const config = computed(() => types[kind.value])
const bytes = computed(() => new TextEncoder().encode(content.value).length)
const recent = computed(() => state.messages.filter((m) => m.kind === kind.value).slice(0, 3))
async function send() {
  problem.value = ''
  try {
    await device.send(kind.value, content.value)
    toast(tr('Received by LVGL'))
    content.value = ''
  } catch (e) {
    problem.value = e.message
  }
}
onLoad((options) => {
  if (types[options.kind]) kind.value = options.kind
  if (options.preset === 'travel')
    content.value =
      kind.value === 'translate'
        ? tr('How do I get to the coastal trail?')
        : tr(
            'Weekend checklist\n\nGlasses and charging cable\nWater bottle and sunscreen\nWalking shoes\n\nLeave a little time to enjoy the view.',
          )
})
</script>
<template>
  <AppShell :title="config.title" :subtitle="config.subtitle" previous>
    <view class="compose-preview">
      <view class="row between">
        <view class="row" style="gap: 6px">
          <AppIcon :name="config.icon" color="#b9cbf7" :size="15" />
          <text>{{ tr('Glasses preview') }}</text>
        </view>
        <text>LVGL</text>
      </view>
      <text class="preview-content">{{ content || tr('Your text will appear here.') }}</text>
      <view class="preview-rule" />
    </view>
    <view class="section-heading">
      <text class="section-title">{{ tr('Edit text') }}</text>
      <text :class="['small', bytes > 2047 ? 'over-limit' : 'muted']">
        {{ bytes }} {{ tr('/ 2047 bytes') }}
      </text>
    </view>
    <view class="card compose-card">
      <textarea
        v-model="content"
        @blur="content = $event.detail.value"
        class="compose-input"
        :placeholder="config.hint"
        :maxlength="2047"
        :aria-label="tr('Message text')"
      />
      <view class="row between">
        <text class="small muted">{{ tr('Plain text') }}</text>
        <button class="text-button" :disabled="!content" @click="content = ''">
          {{ tr('Clear') }}
        </button>
      </view>
    </view>
    <text v-if="problem" class="form-error" role="alert">{{ tr(problem) }}</text>
    <button
      class="primary wide"
      style="margin-top: 20px"
      :disabled="!content.trim() || bytes > 2047 || !state.connected"
      @click="send"
    >
      {{ config.button }}
      <AppIcon name="arrow" :size="18" color="#fff" />
    </button>
    <view class="notice" style="margin-top: 18px">{{ config.description }}</view>
    <view v-if="recent.length">
      <view class="section-heading">
        <text class="section-title">{{ tr('Recently sent') }}</text>
      </view>
      <view class="card recent-messages">
        <view v-for="message in recent" :key="message.id" class="message-record">
          <text>{{ message.text }}</text>
          <text>{{ message.date }} {{ tr('· Received by LVGL') }}</text>
        </view>
      </view>
    </view>
  </AppShell>
</template>
<style scoped>
.compose-preview {
  background: linear-gradient(120deg, #283851, #33304a);
  border-radius: 21px;
  color: #a6b7dc;
  padding: 20px;
  font-size: 9px;
  letter-spacing: 1px;
}
.preview-content {
  white-space: pre-wrap;
  word-break: break-word;
  display: block;
  min-height: 68px;
  max-height: 135px;
  overflow-y: auto;
  color: #e5ecfb;
  font-size: 15px;
  line-height: 1.9;
  margin: 26px 0 16px;
  letter-spacing: 0;
}
.preview-rule {
  height: 2px;
  width: 24px;
  background: #8799c5;
}
.compose-card {
  padding: 16px;
}
.compose-input {
  width: 100%;
  height: 175px;
  font-size: 13px;
  line-height: 1.8;
}
.over-limit {
  color: #c75448;
}
.recent-messages {
  padding: 0 18px;
}
.message-record {
  border-bottom: 1px solid var(--border);
  padding: 16px 0;
}
.message-record:last-child {
  border-bottom: 0;
}
.message-record text:first-child {
  display: block;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  max-height: 75px;
  overflow: hidden;
  line-height: 1.8;
}
.message-record text:last-child {
  display: block;
  font-size: 9px;
  color: var(--muted);
  margin-top: 8px;
}
</style>
