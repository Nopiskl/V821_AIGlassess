<script setup>
import { onLaunch } from '@dcloudio/uni-app'
import { startDevice } from './services/device.js'
import { initLanguage } from './services/i18n.js'
onLaunch(() => {
  initLanguage()
  startDevice()
})
</script>

<style>
@import './styles/theme.css';
</style>
