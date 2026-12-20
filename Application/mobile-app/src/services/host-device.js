import { blobAction } from './blob-store.js'
import { MAX_FILE_BYTES } from './limits.js'

const KEY = 'v821-companion.host.v1'
const clone = (value) => JSON.parse(JSON.stringify(value))
const bytes = (value) => new TextEncoder().encode(value).length
const fail = (message) => {
  throw new Error(message)
}
const kindOf = (name) =>
  /\.(png|jpe?g|webp|svg)$/i.test(name)
    ? 'photo'
    : /\.(mp4|webm)$/i.test(name)
      ? 'video'
      : /\.(wav|mp3|opus)$/i.test(name)
        ? 'audio'
        : 'note'
const date = () => new Date().toLocaleString('sv-SE').slice(0, 16)
const id = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
const hex = (data) => Array.from(data, (n) => n.toString(16).padStart(2, '0')).join('')
function unhex(value) {
  if (
    typeof value !== 'string' ||
    value.length > 8192 ||
    value.length % 2 ||
    /[^\da-f]/i.test(value)
  )
    fail('Invalid file chunk.')
  return Uint8Array.from(value.match(/../g) || [], (pair) => parseInt(pair, 16))
}
export async function hostRPC(body) {
  let response
  try {
    response = await fetch('/api/host/rpc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Aiglass-Host': '1' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    fail('Cannot reach LVGL. Check the host service.')
  }
  let result
  try {
    result = await response.json()
  } catch {
    fail('Check that the bridge or proxy is running.')
  }
  if (!response.ok || !result.ok) {
    const reason = {
      '-17': 'A file with this name already exists at the destination.',
      '-2': 'File or folder not found.',
      '-95': 'Unavailable on this host.',
      '-22': 'Invalid parameter or transfer offset.',
      '-27': 'File exceeds the size limit.',
      '-11':
        body.op === 'pair'
          ? 'Too many attempts. Try again in 30 seconds.'
          : 'LVGL message queue is full. Try again later.',
      '-13':
        body.op === 'pair' ? 'Incorrect code. Check your glasses.' : 'Pairing expired. Pair again.',
      '-114': 'Already paired. Unpair on your glasses first.',
    }[String(result.code)]
    const error = new Error(reason || (response.ok ? result.error : null) || 'LVGL request failed.')
    error.code = result.code
    throw error
  }
  return result
}

export function createHostDevice({ storage }) {
  let saved
  try {
    saved = JSON.parse(storage.getItem(KEY) || 'null')
  } catch {
    /* Start with empty host data. */
  }
  let binding =
    saved?.binding &&
    /^[a-f0-9]{32}$/.test(saved.binding.deviceId) &&
    /^[a-f0-9]{64}$/.test(saved.binding.credential)
      ? saved.binding
      : null
  const state = {
    device: binding ? saved?.device || null : null,
    connected: false,
    settings: {
      nickname: '',
      theme: 'light',
      notifications: true,
      compact: false,
      ...saved?.settings,
    },
    files: (saved?.files || []).filter((f) => f.location === 'phone'),
    transfers: (saved?.transfers || []).map((t) =>
      ['running', 'queued'].includes(t.status)
        ? { ...t, status: 'paused', reason: 'Page reloaded. Tap Resume to continue.' }
        : t,
    ),
    messages: saved?.messages || [],
    savedApps: saved?.savedApps || [],
    storageWarning: '',
    capabilities: {},
  }
  const listeners = new Set()
  let polling = false,
    lastPoll = 0,
    working = false,
    workingTask = null,
    enabled = false,
    session = 0
  const emit = () => {
    try {
      storage.setItem(KEY, JSON.stringify({ ...state, binding }))
    } catch {
      state.storageWarning = 'Storage is low. Task history may not be saved.'
    }
    for (const listener of listeners) listener(clone(state))
  }
  const connected = () => {
    if (!state.connected || !enabled) fail('LVGL host is offline.')
  }
  const file = (fileId) =>
    state.files.find((f) => f.id === fileId) || fail('File no longer exists.')
  const name = (value) => {
    value = String(value).trim()
    if (!value || value.startsWith('.') || /[\\/\x00-\x1f]/.test(value) || bytes(value) > 120)
      fail('Use 1–120 bytes without paths or control characters.')
    return value
  }
  const busy = (fileId) =>
    state.transfers.some((t) => t.fileId === fileId && !['done', 'cancelled'].includes(t.status))
  function forgetBinding() {
    binding = null
    enabled = false
    session++
    state.device = null
    state.connected = false
    state.capabilities = {}
    state.files = state.files.filter((f) => f.location === 'phone')
    state.transfers.forEach((t) => {
      if (!['done', 'cancelled'].includes(t.status)) {
        t.status = 'cancelled'
        t.reason = 'Device unpaired'
      }
    })
    emit()
  }
  async function rpc(body) {
    if (!binding) fail('Pair your glasses first.')
    const credential = binding.credential
    try {
      return await hostRPC({ ...body, credential })
    } catch (error) {
      if (error.code === -13 && binding?.credential === credential) forgetBinding()
      throw error
    }
  }
  async function refresh() {
    const generation = session
    const result = await rpc({ op: 'status' })
    if (!enabled || session !== generation) return
    if (!binding || result.device_id !== binding.deviceId) {
      forgetBinding()
      fail('Device changed. Pair again.')
    }
    const lists = await Promise.all(
      ['inbox', 'notes', 'media'].map(async (folder) => {
        const { files } = await rpc({ op: 'list', folder })
        return files.map((f) => ({
          id: `remote:${folder}/${f.name}`,
          remotePath: `${folder}/${f.name}`,
          name: f.name,
          size: f.size,
          folder,
          location: 'glasses',
          kind: kindOf(f.name),
          date: 'Device file',
        }))
      }),
    )
    if (!enabled || session !== generation) return
    state.device = {
      id: result.device_id,
      name: result.runtime === 'linux-host' ? 'Linux host LVGL' : 'V821 AI Glasses',
      ssid: 'Paired and connected',
      battery: result.battery,
      protocolVersion: result.version,
    }
    state.capabilities = result.capabilities
    state.connected = true
    state.files = [...lists.flat(), ...state.files.filter((f) => f.location === 'phone')]
    emit()
  }
  async function contents(f, limit = MAX_FILE_BYTES) {
    if (f.blobId) {
      const value = await blobAction('get', f.blobId)
      if (!value) fail('Local file was cleared. Import it again.')
      return value
    }
    connected()
    if (!f.remotePath || f.size > MAX_FILE_BYTES) fail('File exceeds the size limit.')
    const parts = []
    let offset = 0
    do {
      const response = await rpc({ op: 'get', path: f.remotePath, offset })
      const part = unhex(response.data_hex)
      if (response.offset !== offset + part.length || (!part.length && !response.final))
        fail('Invalid read offset.')
      parts.push(part)
      offset = response.offset
      if (offset > MAX_FILE_BYTES) fail('File exceeds the size limit.')
      if (response.final || offset >= limit) break
    } while (true)
    const type =
      f.kind === 'photo'
        ? {
            svg: 'image/svg+xml',
            png: 'image/png',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            webp: 'image/webp',
          }[f.name.split('.').pop().toLowerCase()] || ''
        : 'application/octet-stream'
    return new Blob(parts, { type })
  }
  async function cleanup(task) {
    if (task.destination === 'glasses') await rpc({ op: 'abort_put', name: task.name })
    else {
      for (let offset = 0; offset < task.offset || (offset === 0 && !task.size); offset += 4096)
        await blobAction('delete', `${task.id}:${offset}`)
    }
  }
  async function run(task) {
    working = true
    workingTask = task.id
    task.status = 'running'
    task.reason = ''
    emit()
    try {
      const source = task.source
      const blob = task.destination === 'glasses' ? await contents(source) : null
      while (task.status === 'running' && state.connected && enabled) {
        const offset = task.offset
        let response
        if (blob) {
          const part = new Uint8Array(await blob.slice(offset, offset + 4096).arrayBuffer())
          response = await rpc({
            op: 'put',
            name: task.name,
            offset,
            data_hex: hex(part),
            final: offset + part.length >= blob.size,
          })
          if (
            response.offset !== offset + part.length ||
            response.final !== (response.offset === blob.size)
          )
            fail('Invalid upload offset.')
        } else {
          response = await rpc({ op: 'get', path: source.remotePath, offset })
          const part = unhex(response.data_hex)
          if (
            response.offset !== offset + part.length ||
            (!part.length && !response.final) ||
            response.offset > task.size
          )
            fail('Source changed. Start a new transfer.')
          await blobAction('put', `${task.id}:${offset}`, new Blob([part]))
        }
        task.offset = response.offset
        task.progress = task.size ? Math.min(99, Math.floor((task.offset * 100) / task.size)) : 0
        emit()
        if (response.final) {
          if (task.offset !== task.size) fail('File size changed. Transfer incomplete.')
          if (!blob) {
            const parts = []
            for (let n = 0; n < task.offset || (n === 0 && !task.size); n += 4096) {
              const part = await blobAction('get', `${task.id}:${n}`)
              if (!part) fail('Download chunks were cleared. Transfer again.')
              parts.push(part)
            }
            const blobId = `host-file:${task.id}`
            await blobAction(
              'put',
              blobId,
              new Blob(parts, {
                type:
                  source.kind === 'photo'
                    ? {
                        svg: 'image/svg+xml',
                        png: 'image/png',
                        jpg: 'image/jpeg',
                        jpeg: 'image/jpeg',
                        webp: 'image/webp',
                      }[source.name.split('.').pop().toLowerCase()] || ''
                    : 'application/octet-stream',
              }),
            )
            state.files.unshift({
              ...source,
              id: id(),
              location: 'phone',
              remotePath: undefined,
              blobId,
              date: date(),
            })
            await cleanup(task)
          }
          task.reason = task.status === 'cancelled' ? 'Transfer finished before cancellation.' : ''
          task.status = 'done'
          task.progress = 100
          emit()
          await refresh()
          break
        }
      }
      if (task.status === 'running' && (!state.connected || !enabled)) {
        task.status = 'paused'
        task.reason = 'Host disconnected'
        emit()
      }
      if (task.status === 'cancelled') await cleanup(task)
    } catch (error) {
      if (task.status !== 'cancelled' && task.status !== 'done') {
        task.status = 'failed'
        task.reason = error.message
      }
      emit()
    } finally {
      working = false
      workingTask = null
    }
  }
  const api = {
    snapshot: () => clone(state),
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    hasBinding: () => !!binding,
    async discover() {
      const result = await hostRPC({ op: 'hello' })
      if (result.version !== 2 || !/^[a-f0-9]{32}$/.test(result.device_id))
        fail('Incompatible protocol. Update the LVGL service.')
      return {
        id: result.device_id,
        name: result.runtime === 'linux-host' ? 'Linux host LVGL' : 'V821 AI Glasses',
        paired: result.paired,
      }
    },
    async pair({ deviceId, code }) {
      if (!/^\d{6}$/.test(code)) fail('Enter the six digits on the display.')
      const found = await api.discover()
      if (found.id !== deviceId) fail('Device changed. Search again.')
      const result = await hostRPC({ op: 'pair', code })
      if (!/^[a-f0-9]{64}$/.test(result.credential)) fail('Invalid pairing response.')
      binding = { deviceId, credential: result.credential }
      emit()
      await api.connect(true)
    },
    async connect(value) {
      if (value && !binding) fail('Pair your glasses first.')
      session++
      enabled = !!value
      if (!value) {
        state.connected = false
        state.transfers.forEach((t) => {
          if (['running', 'queued'].includes(t.status)) {
            t.status = 'paused'
            t.reason = 'Host disconnected'
          }
        })
        emit()
        return
      }
      try {
        await refresh()
      } catch (error) {
        state.connected = false
        emit()
        throw error
      }
    },
    async tick() {
      if (!enabled) return
      if (!polling && Date.now() - lastPoll > 3000) {
        polling = true
        lastPoll = Date.now()
        try {
          await refresh()
        } catch {
          state.connected = false
          emit()
        } finally {
          polling = false
        }
      }
      if (!working && state.connected) {
        const task = [...state.transfers].reverse().find((t) => t.status === 'queued')
        if (task) await run(task)
      }
    },
    refresh,
    contents,
    async unpair() {
      connected()
      if (working) fail('Pause the transfer and let the current chunk finish.')
      await rpc({ op: 'unpair' })
      forgetBinding()
    },
    settings(patch) {
      Object.assign(state.settings, patch)
      emit()
    },
    importFile({ name: filename, size, blobId }) {
      filename = name(filename)
      if (!Number.isFinite(size) || size < 0 || size > MAX_FILE_BYTES)
        fail('Each file can be up to 32 MiB.')
      if (state.files.some((f) => f.location === 'phone' && f.name === filename))
        fail('A file with this name already exists on the phone.')
      const record = {
        id: id(),
        name: filename,
        size,
        blobId,
        location: 'phone',
        folder: 'inbox',
        kind: kindOf(filename),
        date: date(),
      }
      state.files.unshift(record)
      emit()
      return clone(record)
    },
    async renameFile(fileId, value) {
      const f = file(fileId)
      const newName = name(value)
      if (busy(fileId)) fail('Finish or cancel this transfer first.')
      if (f.remotePath) {
        connected()
        await rpc({ op: 'rename', path: f.remotePath, name: newName })
        await refresh()
      } else {
        if (
          state.files.some(
            (other) => other.id !== f.id && other.location === 'phone' && other.name === newName,
          )
        )
          fail('A file with this name already exists on the phone.')
        f.name = newName
        f.kind = kindOf(newName)
        emit()
      }
      return clone(
        state.files.find(
          (item) =>
            item.name === newName && item.location === f.location && item.folder === f.folder,
        ),
      )
    },
    async deleteFiles(ids) {
      const records = ids.map(file)
      if (ids.some(busy)) fail('Finish or cancel transfers for the selected files first.')
      for (const f of records) {
        if (f.remotePath) {
          connected()
          await rpc({ op: 'delete', path: f.remotePath })
        }
        state.files = state.files.filter((other) => other.id !== f.id)
        emit()
      }
      if (enabled && state.connected) await refresh()
    },
    transfer(fileId) {
      connected()
      const f = file(fileId)
      if (f.size > MAX_FILE_BYTES) fail('File exceeds 32 MiB.')
      if (busy(fileId)) fail('This file is already in the queue.')
      const destination = f.location === 'phone' ? 'glasses' : 'phone'
      if (
        state.files.some(
          (other) =>
            other.location === destination &&
            other.name === f.name &&
            (destination === 'phone' || other.folder === 'inbox'),
        )
      )
        fail('A file with this name already exists at the destination.')
      const task = {
        id: id(),
        fileId,
        source: clone(f),
        name: f.name,
        size: f.size,
        destination,
        offset: 0,
        progress: 0,
        status: 'queued',
        reason: '',
        date: date(),
      }
      state.transfers.unshift(task)
      emit()
      return clone(task)
    },
    async transferAction(taskId, action) {
      const t = state.transfers.find((item) => item.id === taskId) || fail('Task not found.')
      if (action === 'pause' && ['running', 'queued'].includes(t.status)) {
        t.status = 'paused'
        t.reason = 'Paused'
      } else if (action === 'resume' && ['paused', 'failed'].includes(t.status)) {
        connected()
        if (workingTask === t.id) fail('Finishing this chunk. Resume shortly.')
        if (t.status === 'failed') {
          await cleanup(t)
          t.offset = 0
          t.progress = 0
        }
        t.status = 'queued'
        t.reason = ''
      } else if (action === 'cancel' && !['done', 'cancelled'].includes(t.status)) {
        const wasRunning = workingTask === t.id
        t.status = 'cancelled'
        if (!wasRunning) await cleanup(t)
      } else fail('Action unavailable for this task.')
      emit()
    },
    async send(kind, text) {
      connected()
      if (!text.trim() || bytes(text) > 2047) fail('Content must be 1–2047 bytes.')
      let request
      if (kind === 'note') request = { op: 'note', name: `phone-${id()}.txt`, text }
      else if (kind === 'notify') request = { op: 'notify', text }
      else if (['chat', 'translate'].includes(kind)) request = { op: 'input', target: kind, text }
      else if (kind === 'navigate') {
        if (bytes(text) > 255) fail('Directions can be up to 255 bytes.')
        request = { op: 'navigation', text, speed_kmh: 0, distance_km: 0 }
      } else fail('Unsupported content type.')
      await rpc(request)
      state.messages.unshift({ id: id(), kind, text, date: date() })
      state.messages = state.messages.slice(0, 30)
      emit()
      if (kind === 'note') await refresh()
    },
    saveApp(appId) {
      state.savedApps = state.savedApps.includes(appId)
        ? state.savedApps.filter((v) => v !== appId)
        : [...state.savedApps, appId]
      emit()
    },
    clearHistory() {
      state.transfers = state.transfers.filter((t) => !['done', 'cancelled'].includes(t.status))
      emit()
    },
  }
  return api
}
