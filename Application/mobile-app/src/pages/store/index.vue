<script setup>
import { tr } from '../../services/i18n.js'
import { ref, computed } from 'vue'
import AppShell from '../../components/AppShell.vue'
import AppIcon from '../../components/AppIcon.vue'
import Sheet from '../../components/Sheet.vue'
import { catalog } from '../../services/catalog.js'
import { state, device, go, usePairedPage, toast } from '../../services/device.js'
usePairedPage()
const search = ref(''),
  filter = ref('All'),
  selected = ref(null)
const list = computed(() =>
  catalog.filter(
    (item) =>
      (filter.value === 'All' || item.category === filter.value) &&
      (item.name + item.description).toLowerCase().includes(search.value.trim().toLowerCase()),
  ),
)
function useItem(item) {
  selected.value = null
  if (item.theme) {
    device.settings({ theme: item.theme })
    toast(tr('Phone theme updated'))
  } else go(item.action, item.query)
}
</script>
<template>
  <AppShell
    :title="tr('Explore')"
    :eyebrow="tr('Tools and themes for your glasses')"
    active="store"
  >
    <view class="search-field">
      <AppIcon name="search" color="#9aa5b8" :size="19" />
      <input
        v-model="search"
        :placeholder="tr('Search tools, themes or templates')"
        :aria-label="tr('Search store')"
      />
    </view>
    <button v-if="!search" class="store-featured" @click="selected = catalog[0]">
      <view class="store-orbit orbit-a" />
      <view class="store-orbit orbit-b" />
      <text class="featured-tag">{{ tr('THIS WEEK / COLLECTION 01') }}</text>
      <text class="featured-title">
        {{ tr('Travel light.') }}
        <br />
        {{ tr('Take in the view.') }}
      </text>
      <text class="featured-desc">{{ tr('Pack for your next trip with one list.') }}</text>
      <view class="featured-bottom">
        <text>{{ tr('Explore travel template') }}</text>
        <view class="featured-arrow"><AppIcon name="arrow" color="#fff" :size="18" /></view>
      </view>
      <view class="travel-symbol"><AppIcon name="compass" color="#dee5ff" :size="68" /></view>
    </button>
    <view class="chips">
      <button
        v-for="category in ['All', 'Tools', 'Themes', 'Templates']"
        :key="category"
        class="chip"
        :class="{ active: filter === category }"
        @click="filter = category"
      >
        {{ tr(category) }}
      </button>
    </view>
    <view class="section-heading" style="margin-top: 22px">
      <text class="section-title">{{ tr('Top picks') }}</text>
      <text class="pill neutral">{{ tr('Local catalog') }}</text>
    </view>
    <view class="store-list">
      <button v-for="item in list" :key="item.id" class="store-item" @click="selected = item">
        <view class="store-icon" :style="{ background: item.color + '16' }">
          <AppIcon :name="item.icon" :color="item.color" :size="28" />
        </view>
        <view class="grow">
          <view class="row" style="gap: 7px">
            <text class="row-title">{{ item.name }}</text>
            <text v-if="state.savedApps.includes(item.id)" class="saved-dot">
              {{ tr('Saved') }}
            </text>
          </view>
          <text class="row-subtitle">{{ item.description }}</text>
          <text class="item-tag">{{ tr(item.category) }} · {{ item.tag }}</text>
        </view>
        <AppIcon name="plus" :size="17" color="#8b98b4" />
      </button>
    </view>
    <view v-if="!list.length" class="empty">
      <text class="row-title">{{ tr('No matches') }}</text>
      <text class="row-subtitle">{{ tr('Try another keyword or category.') }}</text>
    </view>
    <text class="store-footnote">
      {{ tr('Favorites and themes are local. The store cannot install apps on your glasses.') }}
    </text>
    <Sheet :open="!!selected" :title="selected?.name" @close="selected = null">
      <template v-if="selected">
        <view class="detail-icon" :style="{ background: selected.color + '16' }">
          <AppIcon :name="selected.icon" :color="selected.color" :size="40" />
        </view>
        <text class="pill">{{ selected.tag }}</text>
        <text class="detail-description">{{ selected.detail }}</text>
        <view class="button-row">
          <button class="secondary" @click="device.saveApp(selected.id)">
            <AppIcon name="heart" :size="18" color="#667eea" />
            {{ state.savedApps.includes(selected.id) ? tr('Unsave') : tr('Save favorite') }}
          </button>
          <button class="primary" @click="useItem(selected)">{{ selected.label }}</button>
        </view>
      </template>
    </Sheet>
  </AppShell>
</template>
<style scoped>
.store-featured {
  display: block;
  position: relative;
  overflow: hidden;
  text-align: left;
  padding: 23px;
  border-radius: 23px;
  margin-top: 20px;
  width: 100%;
  background: linear-gradient(120deg, #667eea, #7268b2);
  color: white;
}
.featured-tag {
  position: relative;
  display: block;
  letter-spacing: 1px;
  font-size: 8px;
  color: #dee4ff;
}
.featured-title {
  position: relative;
  z-index: 1;
  display: block;
  font-size: 23px;
  font-weight: 650;
  line-height: 1.6;
  margin-top: 20px;
  letter-spacing: -0.5px;
}
.featured-desc {
  display: block;
  position: relative;
  z-index: 1;
  font-size: 10px;
  color: #e0e5ff;
  margin-top: 10px;
}
.featured-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 22px;
  font-size: 10px;
  position: relative;
  z-index: 1;
}
.featured-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 27px;
  height: 27px;
  border: 1px solid #ffffff4d;
  border-radius: 50%;
}
.store-orbit {
  position: absolute;
  border: 1px solid #ffffff26;
  width: 230px;
  height: 230px;
  border-radius: 50%;
  right: -90px;
  top: 35px;
}
.orbit-b {
  width: 180px;
  height: 180px;
  top: 60px;
  right: -65px;
}
.travel-symbol {
  position: absolute;
  right: 10px;
  top: 77px;
  transform: rotate(20deg);
  opacity: 0.45;
}
.store-list {
  background: var(--surface);
  padding: 0 18px;
  border-radius: 21px;
}
.store-item {
  width: 100%;
  padding: 20px 0;
  border-bottom: 1px solid var(--border);
  gap: 13px;
  text-align: left;
}
.store-item:last-child {
  border-bottom: none;
}
.store-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 17px;
  flex-shrink: 0;
}
.store-item .row-subtitle {
  font-size: 10px;
  line-height: 1.7;
}
.item-tag {
  display: block;
  font-size: 8px;
  color: #98a3b7;
  margin-top: 7px;
}
.saved-dot {
  color: #667eea;
  font-size: 9px;
}
.store-footnote {
  display: block;
  text-align: center;
  font-size: 10px;
  color: var(--muted);
  line-height: 1.8;
  margin-top: 23px;
}
.detail-icon {
  width: 88px;
  height: 88px;
  border-radius: 25px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 10px 0 20px;
}
.detail-description {
  display: block;
  line-height: 1.9;
  color: var(--muted);
  font-size: 13px;
  margin-top: 18px;
}
</style>
