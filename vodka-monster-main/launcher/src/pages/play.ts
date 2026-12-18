import { backendText } from '../backend-text'
import { icons, segmentedTitleControls } from '../controls'
import { updateFrameMetrics } from '../frameMetrics'
import { graphicsPresets, matchesPreset, presetOverrides } from '../graphics-presets'
import { getLanguage, t } from '../i18n'
import {
  compactGpuName,
  displayChoice,
  el,
  formatBytes,
  formatDuration,
  frameGenerationOptions,
  getFieldDimState,
  isNvidiaGpu,
  renderResolutionSelectHtml,
  renderSegmentedHtml,
  renderUpscalerModeSelectHtml,
  replaceContent,
  runtimeNote,
  selectedRuntimes,
  settingValue,
  tx,
} from '../render'
import { playWhenDone, shadersReady } from '../preparation'
import { ShaderStats } from '../shaderStats'
import { state } from '../state'
import { type LogLine, type ProcessKind } from '../types'
import { esc } from '../ui'
import { type Page, views } from '../views'
import { firstRunSubtitle, renderFirstRunSetup, showFirstRun, updateFirstRunActions } from './first-run'

function resetLiveMetrics(kind: ProcessKind): void {
  state.telemetry = { startedAt: Date.now(), fps: null, frameMs: null }
  if (kind === 'play') state.shaderResult = undefined
  if (kind === 'shaders') {
    state.shaderStats = new ShaderStats()
    state.shaderResult = undefined
  }
}

function ingestLogMetrics(line: LogLine): void {
  const text = line.text
  if (state.process?.active && state.process.kind === 'play') {
    updateFrameMetrics(state.telemetry, text)
  }
  if (state.process?.active && state.process.kind === 'shaders' && state.shaderStats.ingest(text)) updateShaderDrawer()
}

function updateShaderDrawer(): void {
  const result = el('shader-result')
  const summary = el('shader-result-text')
  if (result && summary) {
    result.hidden = !state.shaderResult || !!state.process?.active || (state.firstRunPending && state.shaderResult.interrupted)
    if (state.shaderResult) summary.textContent = state.shaderStats.summary(state.shaderResult.interrupted, t, getLanguage())
  }
  const drawer = el('shader-drawer')
  const show = !!state.process?.active && state.process.kind === 'shaders'
  if (drawer) drawer.hidden = !show
  const limitEl = el('shader-compile-limit')
  if (limitEl) {
    const limit = show ? state.shaderStats.compileLimit : null
    const notice = !limit ? '' : limit.reason === 'commit'
      ? state.boot?.platform?.requiredChecks.includes('setup')
        ? t('Memory is low. Worker limit reduced to {0}.', limit.workers)
        : t('Windows is near its commit limit. Worker limit reduced to {0}.', limit.workers)
      : t('Available RAM is low. Worker limit reduced to {0}.', limit.workers)
    limitEl.hidden = !notice
    if (limitEl.textContent !== notice) limitEl.textContent = notice
  }
  if (!show || !state.process) return

  const msgEl = el('shader-msg')
  const pctEl = el('shader-pct')
  const track = el('shader-track')
  const fill = el('shader-fill')
  const cTrans = el('shader-c-translated')
  const cCached = el('shader-c-cached')
  const cPipes = el('shader-c-pipelines')
  const cElapsed = el('shader-c-elapsed')

  const label = el('shader-counter-label')
  if (label) label.textContent = t(state.shaderStats.label)
  const done = state.process.done ?? state.shaderStats.done
  const total = state.process.total ?? state.shaderStats.total
  const hasDeterminate = done != null && total != null && total > 0
  const pct = hasDeterminate ? Math.min(100, Math.round((Math.min(done, total) / total) * 100)) : null

  if (msgEl) {
    if (hasDeterminate) {
      msgEl.textContent = state.shaderStats.compatibility ? t('Translating shaders in compatibility mode')
        : done >= total ? t('Finishing…') : t('Translating shaders')
    } else if (!state.process.message || /^preparing shaders$/i.test(state.process.message.trim()) || /^starting/i.test(state.process.message.trim())) {
      msgEl.textContent = state.firstRunPending ? t('Scanning game shader archives…') : t('Scanning game shader archives (~1–2 min on first pass)…')
    } else {
      msgEl.textContent = backendText(state.process.message)
    }
  }

  if (pctEl) pctEl.textContent = pct != null ? `${pct}%` : '…'
  const eta = el('shader-eta')
  if (eta) {
    const elapsed = state.telemetry.startedAt ? Date.now() - state.telemetry.startedAt : 0
    eta.textContent = hasDeterminate && done > 0 && done < total && elapsed > 0
      ? t('About {0} left', formatDuration(Math.ceil(elapsed * (total - done) / done / 1000) * 1000))
      : hasDeterminate && done >= total ? t('Finishing…') : t('Estimating…')
  }
  if (track && fill) {
    if (pct == null) track.removeAttribute('aria-valuenow')
    else track.setAttribute('aria-valuenow', String(pct))
    track.classList.toggle('indeterminate', !hasDeterminate)
    fill.style.width = pct != null ? `${pct}%` : '34%'
  }

  if (cTrans) {
    cTrans.textContent =
      done != null && total != null ? t('{0} / {1}', done.toLocaleString(getLanguage()), total.toLocaleString(getLanguage())) : done != null ? done.toLocaleString(getLanguage()) : '—'
  }
  if (cCached) cCached.textContent = state.shaderStats.cached != null ? state.shaderStats.cached.toLocaleString(getLanguage()) : '—'
  if (cPipes) cPipes.textContent = state.shaderStats.pipelines != null ? state.shaderStats.pipelines.toLocaleString(getLanguage()) : '—'
  if (cElapsed) {
    cElapsed.textContent = state.telemetry.startedAt ? formatDuration(Date.now() - state.telemetry.startedAt) : '00:00'
  }
}

function isPlaying(): boolean {
  return !!state.process?.active && state.process.kind === 'play'
}

function playHeading(): [string, string] {
  if (isPlaying()) return [t('Playing'), t('Changes here apply the next time you start the game. Press F10 in game to change settings now.')]
  if (showFirstRun()) return [t('Set up VODKA'), firstRunSubtitle()]
  if (state.process?.active && state.process.kind === 'shaders') {
    return [t('Preparing shaders'), playWhenDone()
      ? t('The game starts when preparation finishes.')
      : t('You can change settings while shaders are prepared.')]
  }
  if (state.process?.crash) {
    return [t('The game closed unexpectedly'), '']
  }
  const gpu = compactGpuName(state.hardware?.gpu)
  const vram = state.hardware?.vramBytes
  return [shadersReady() ? t('Ready to play') : t('Play'), vram ? t('{0} · {1} video memory', gpu, formatBytes(vram)) : gpu]
}

function renderFactsBarInner(): string {
  const { recommended, pending } = selectedRuntimes()
  const checked = state.runtimesChecked && !!recommended.length
  const problems = state.setupChecks.filter(check => check.status === 'bad' || check.status === 'warn').length
  const gameProblem = state.setupChecks.some(check => check.id === 'gamefiles' && check.status === 'bad')
  const preparing = state.process?.active && state.process.kind === 'shaders'
  const ready = shadersReady()
  const fact = (id: string, dot: string, label: string, action: string): string => `
    <button type="button" class="fact-item clickable" id="fact-${id}" ${action}>
      <span class="dot ${dot}"></span><span>${esc(label)}</span>
    </button>`
  return [
    fact('game', gameProblem ? 'warn' : 'ok', t('Game folder'), `data-jump-settings="game" data-focus-path="gameDir" title="${esc(state.config.paths.gameDir)}"`),
    fact('runtimes', !checked ? 'hollow' : pending.length ? 'warn' : 'ok',
      !checked ? t('Runtimes') : pending.length ? t('Runtimes · {0} pending', pending.length) : t('Runtimes verified'),
      'data-tab="Runtimes"'),
    fact('shaders', preparing ? 'live' : ready ? 'ok' : 'hollow',
      preparing ? t('Shaders · Preparing') : ready ? t('Shaders ready') : t('Shaders · Not checked'),
      preparing || ready ? 'data-tab="Logs"' : 'popovertarget="launch-menu"'),
    fact('pc', problems ? 'warn' : state.setupChecks.length ? 'ok' : 'hollow',
      state.setupChecks.length ? t('PC recommendations · {0}', problems) : t('Review PC recommendations'), 'data-tab="Setup"'),
  ].join('')
}

const lastFacts = new WeakMap<HTMLElement, string>()

function updateFactsBar(): void {
  const bar = el('play-facts')
  if (!bar) return
  bar.hidden = state.tab !== 'Play' || showFirstRun() || isPlaying()
  if (bar.hidden) return
  const html = renderFactsBarInner()
  if (lastFacts.get(bar) !== html) {
    replaceContent(bar, html)
    lastFacts.set(bar, html)
  }
}

function renderPresetRow(): { hint: string; control: string } {
  const presets = graphicsPresets()
  const current = presets.find(matchesPreset)
  const entry = current ?? presets[0]
  const buttons = presets.map(item => `
    <button type="button" class="seg-btn" role="radio" id="graphics-${item.id}" data-action="graphics-preset"
      data-profile="${item.id}" title="${esc(item.description)}" aria-checked="${item === current}"
      tabindex="${item === entry ? 0 : -1}"${state.hardwarePending ? ' disabled' : ''}>${tx(item.label)}</button>`).join('')
  return {
    hint: state.hardwarePending ? t('Detecting…') : current?.description ?? t('Custom mix'),
    control: `<div class="segmented" role="radiogroup" aria-label="${tx('Preset')}">${buttons}</div>`,
  }
}

function generatorSelect(disabled: boolean): string {
  const options = segmentedTitleControls.frame_generator.filter(option => option.value !== 'dlss' || isNvidiaGpu())
  const current = settingValue('frame_generator')
  return `<div class="select-wrap generator-select">
    <select class="select-native" id="quick-generator" aria-label="${tx('Frame generator')}" data-setting="frame_generator"${disabled ? ' disabled' : ''}>
      ${options.map(option => `<option value="${esc(option.value)}"${current === option.value ? ' selected' : ''}>${tx(option.label)}</option>`).join('')}
    </select><span class="select-chevron">${icons.chevron}</span>
  </div>`
}

function renderQuickGraphicsInner(): string {
  const up = settingValue('upscaler')
  const fg = settingValue('frame_generation')
  const gen = settingValue('frame_generator')
  const generatorDisabled = getFieldDimState('frame_generator').disabled
  const preset = renderPresetRow()
  const pins = state.config.linux?.pins
  const pinned = t('Pinned in Settings → Game & Launcher')
  const overrides = presetOverrides().length
    ? `<button type="button" class="link-btn" data-jump-settings="game" data-show-overrides>${tx('Launch overrides')}</button>` : ''
  const wantsXessFg = !generatorDisabled && gen === 'xess'
  const row = (label: string, hint: string, control: string, note = ''): string => `
    <div class="quick-item">
      <div class="quick-copy">
        <span class="quick-label">${esc(label)}</span>
        ${hint ? `<small class="quick-hint">${esc(hint)}</small>` : ''}
      </div>
      <div class="quick-pair">${control}</div>
      ${note}
    </div>`
  return `<div class="quick-grid">
    ${row(t('Preset'), preset.hint, preset.control, overrides)}
    ${row(t('Console profile'), t('Series S uses less video memory. Series X shows more detail.'),
      renderSegmentedHtml('option', 'console', state.config.launch.console, [
        { value: 'series-s', label: 'Series S' }, { value: 'series-x', label: 'Series X' },
      ]))}
    ${row(t('Resolution'), '', renderResolutionSelectHtml('quick-resolution'))}
    ${row(t('Upscaler'), pins?.upscaler || pins?.upscaler_mode ? pinned : displayChoice('upscaler_mode') !== settingValue('upscaler_mode') && up !== 'off'
      ? t('DLAA is unavailable with these settings. Using Quality.') : '',
      renderSegmentedHtml('setting', 'upscaler', up, segmentedTitleControls.upscaler) +
        renderUpscalerModeSelectHtml('quick-upscaler-mode', up === 'off'),
      up === 'xess' && !wantsXessFg ? runtimeNote('xess') : runtimeNote('dlss'))}
    ${row(t('Frame generation'), pins?.frame_generation ? pinned : '',
      renderSegmentedHtml('setting', 'frame_generation', fg, frameGenerationOptions()) + generatorSelect(generatorDisabled),
      wantsXessFg ? runtimeNote('xess') : runtimeNote('dlss'))}
    ${row(t('FPS cap'), pins?.frame_rate ? pinned : '', renderSegmentedHtml('setting', 'frame_rate', settingValue('frame_rate'), segmentedTitleControls.frame_rate))}
  </div>`
}

function updateQuickGraphics(): void {
  const host = el('quick-graphics-body')
  if (host) replaceContent(host, renderQuickGraphicsInner())
  views.updateChrome()
}

// ---- VODKA x MONSTER: Play page (self-contained renderPlay for tests) ----

// Per-VRAM tier selector data (module scope, used by renderPlay and update()).
const TIER_CHIPS: { id: string; label: string; gb: number | null; hint: string }[] = [
  { id: 'auto', label: t('Automatic'), gb: null, hint: t('Detects your GPU VRAM and picks the safest profile.') },
  { id: '4gb', label: '4 GB', gb: 4, hint: t('FG and RR off by default. 720p + FSR performance.') },
  { id: '6gb', label: '6 GB', gb: 6, hint: t('1080p + DLSS quality, RT on.') },
  { id: '8gb', label: '8 GB', gb: 8, hint: t('1080p + DLSS quality, FG 2×, RR on.') },
  { id: '12gb', label: '12 GB+', gb: 12, hint: t('1440p + DLSS quality, FG 2×, RR on.') },
  { id: 'custom', label: t('Custom'), gb: null, hint: t('Keeps your current launch options.') },
]

function renderPlay(): string {
  // t() is provided by the localization system; in tests it may be tx (esc).
  // All t() calls inside renderPlay use static strings without interpolation.
  const t = (text: string, ...args: (string | number)[]): string =>
    typeof tx === 'function' ? tx(text) : text

  function chip(kind: 'fg' | 'rr' | 'rt' | 'safe', label: string, active: boolean): string {
    return `<span class="status-chip status-${kind}" data-chip="${kind}" aria-label="${label}${active ? ' · ' + t('on') : ''}">${label}</span>`
  }

  function renderTierSelector(): string {
    const TIER_CHIPS: { id: string; label: string; gb: number | null; hint: string }[] = [
      { id: 'auto', label: t('Automatic'), gb: null, hint: t('Detects your GPU VRAM and picks the safest profile.') },
      { id: '4gb', label: '4 GB', gb: 4, hint: t('FG and RR off by default. 720p + FSR performance.') },
      { id: '6gb', label: '6 GB', gb: 6, hint: t('1080p + DLSS quality, RT on.') },
      { id: '8gb', label: '8 GB', gb: 8, hint: t('1080p + DLSS quality, FG 2×, RR on.') },
      { id: '12gb', label: '12 GB+', gb: 12, hint: t('1440p + DLSS quality, FG 2×, RR on.') },
      { id: 'custom', label: t('Custom'), gb: null, hint: t('Keeps your current launch options.') },
    ]
    const tier = state.config?.launch?.profileTier ?? 'auto'
    const buttons = TIER_CHIPS.map(chip => {
      const active = chip.id === tier
      return `<button type="button" class="tier-chip" data-tier="${chip.id}" role="radio"
        aria-checked="${active}" tabindex="${active ? 0 : -1}">
        <span class="tier-chip-label">${chip.label}</span>
        ${chip.gb != null ? `<span class="tier-chip-gb">${chip.gb} GB</span>` : ''}
      </button>`
    }).join('')
    const hint = TIER_CHIPS.find(c => c.id === tier)?.hint ?? ''
    return `
      <section class="monster-card monster-card-tier" aria-label="${tx('VRAM profile')}">
        <div class="section-head">
          <h2 class="section-title">${tx('VRAM profile')}</h2>
          <p class="section-desc">${tx('Choose how VODKA tunes the game for your card. Automatic follows your detected VRAM.')}</p>
        </div>
        <div class="tier-grid" role="radiogroup" aria-label="${tx('VRAM profile')}">${buttons}</div>
        <p class="tier-note" id="tier-note">${hint}</p>
      </section>`
  }

  function renderEffectiveSettings(): string {
    const launch = state.config?.launch
    if (!launch) return ''
    const safe = launch?.vramSafeMode ?? false
    const getSetting = (key: string): string => {
      const v = state.config?.launch?.[key as keyof typeof launch]
      return v != null ? String(v) : 'default'
    }
    const fg = getSetting('frame_generation')
    const rr = getSetting('ray_reconstruction')
    const rt = launch.rt ?? 'hardware'
    const frameRate = getSetting('frame_rate')
    const resolution = launch.resolution ?? 'default'
    const upscaler = getSetting('upscaler')
    const upscalerMode = getSetting('upscaler_mode')

    const fgOff = fg === 'off'
    const rrOff = rr === 'off'
    const rtOff = rt === 'off'

    return `
      <section class="monster-card monster-card-effective" aria-label="${tx('Effective launch settings')}">
        <div class="section-head">
          <h2 class="section-title">${tx('Effective settings')}</h2>
          <p class="section-desc">${tx('What will be sent to the game on this launch.')} ${safe ? t('Safe mode is active.') : ''}</p>
        </div>
        <div class="effective-grid">
          <div class="eff-row">
            <span class="eff-label">${tx('Resolution')}</span>
            <span class="eff-value">${esc(resolution)}</span>
          </div>
          <div class="eff-row">
            <span class="eff-label">${tx('Upscaler')}</span>
            <span class="eff-value">${esc(upscaler)} ${esc(upscalerMode)}</span>
          </div>
          <div class="eff-row">
            <span class="eff-label">${tx('Frame generation')}</span>
            ${chip('fg', esc(fg), !fgOff)}
          </div>
          <div class="eff-row">
            <span class="eff-label">${tx('Ray Reconstruction')}</span>
            ${chip('rr', esc(rr), !rrOff)}
          </div>
          <div class="eff-row">
            <span class="eff-label">${tx('Ray tracing')}</span>
            ${chip('rt', esc(rt), !rtOff)}
          </div>
          <div class="eff-row">
            <span class="eff-label">${tx('FPS cap')}</span>
            <span class="eff-value">${esc(frameRate)}</span>
          </div>
          ${safe ? `<div class="eff-row eff-safe">
            <span class="eff-label">${tx('VRAM safe mode')}</span>
            ${chip('safe', t('On'), true)}
          </div>` : ''}
        </div>
        ${safe ? `<p class="safe-notice">${tx('VRAM ≤ 4 GB: FG and RR are off by default for safety. You can override manually in Settings → Graphics.')}</p>` : ''}
      </section>`
  }

  function renderProfileCard(): string {
    const launch = state.config?.launch
    const tier = launch?.profileTier
    if (!tier) return ''
    const hardware = state.hardware
    const vramGb = hardware?.vramGb != null ? `${hardware.vramGb} GB` : t('unknown')
    const safe = launch?.vramSafeMode ?? false
    const reason = launch?.profileReason ? ` · ${esc(launch.profileReason)}` : ''
    const detected = hardware?.gpu ? esc(compactGpuName(hardware.gpu)) : t('Detecting…')
    return `
      <section class="monster-card monster-card-hardware" aria-label="${tx('Hardware profile')}">
        <div class="section-head">
          <h2 class="section-title">${tx('Hardware profile')}</h2>
          <p class="section-desc">${tx('GPU and VRAM detected at startup, and the profile applied.')}</p>
        </div>
        <div class="profile-grid">
          <div class="prof-row">
            <span class="prof-label">${tx('GPU')}</span>
            <span class="prof-value">${detected}</span>
          </div>
          <div class="prof-row">
            <span class="prof-label">${tx('VRAM')}</span>
            <span class="prof-value">${vramGb}</span>
          </div>
          <div class="prof-row">
            <span class="prof-label">${tx('Recommended profile')}</span>
            <span class="prof-value prof-tier">${esc(tier)}${esc(reason)}</span>
          </div>
          ${safe ? `<div class="prof-row prof-safe">
            <span class="prof-label">${tx('VRAM safe mode')}</span>
            <span class="prof-value prof-safe-on">${tx('On · FG and RR off')}</span>
          </div>` : ''}
        </div>
      </section>`
  }

  const setup = showFirstRun()
  return `
    <div class="play-stack">
      <section id="crash-card" tabindex="-1" aria-labelledby="crash-title" hidden></section>
      ${setup ? renderFirstRunSetup() : ''}
      <div class="update-banner" id="update-banner" role="region" aria-label="${tx('VODKA update')}" hidden></div>
      <div class="callout" id="shader-result" hidden>
        <p class="callout-text" id="shader-result-text" role="status"></p>
        <button type="button" class="btn sm ghost" data-action="dismiss-shader-result">${tx('Dismiss')}</button>
      </div>
      <div class="shader-drawer" id="shader-drawer" aria-label="${tx('Shader preparation')}" hidden>
        <div class="shader-drawer-top">
          <div class="shader-drawer-title">
            <span class="shader-drawer-msg" id="shader-msg">${tx('Starting…')}</span>
          </div>
        </div>
        <p class="callout-text" id="shader-compile-limit" role="status" hidden></p>
        <dl class="shader-counters">
          <div class="shader-counter"><dt id="shader-counter-label">${tx('Processed')}</dt><dd id="shader-c-translated">—</dd></div>
          <div class="shader-counter"><dt>${tx('Cached')}</dt><dd id="shader-c-cached">—</dd></div>
          <div class="shader-counter"><dt>${tx('Pipelines')}</dt><dd id="shader-c-pipelines">—</dd></div>
          <div class="shader-counter"><dt>${tx('Elapsed')}</dt><dd id="shader-c-elapsed">00:00</dd></div>
        </dl>
      </div>

      <header class="monster-header">
        <div class="monster-brand">
          <span class="monster-name">VODKA</span><span class="monster-cross"> x </span><span class="monster-sub">MONSTER</span>
        </div>
        <div class="monster-subtitle">${tx('Fork by Xamryo · GitHub')}</div>
      </header>

      ${renderProfileCard()}
      ${renderEffectiveSettings()}
      ${renderTierSelector()}

      ${!setup ? `
      <section class="monster-actions">
        <button type="button" class="btn btn-launch monster-btn-play" data-process="play" aria-label="${tx('Play')}">
          ${icons.play}<span>${tx('Play')}</span>
        </button>
        <button type="button" class="btn btn-sm monster-btn-custom" data-jump-settings="graphics" aria-label="${tx('Customize settings')}">
          ${tx('Customize settings')}
        </button>
        <button type="button" class="btn btn-sm ghost" data-tab="Logs" aria-label="${tx('Open logs')}">
          ${icons.console}<span>${tx('Logs')}</span>
        </button>
      </section>
      ` : ''}

      ${!setup ? `<section class="quick-card quick-graphics" aria-label="${tx('Quick graphics settings')}">
        <div class="section-head">
          <h2 class="section-title">${tx('Graphics')}</h2>
          <span id="settings-sync-pill" class="sync-pill" role="status" hidden></span>
          <button type="button" class="link-btn" data-jump-settings="graphics">
            <span>${tx('All settings')}</span>${icons.arrowRight}
          </button>
        </div>
        <div id="quick-graphics-body">${renderQuickGraphicsInner()}</div>
      </section>` : ''}
    </div>`
}

const playPage: Page = {
  render: renderPlay, restoreFocus: true,
  update() {
    if (showFirstRun()) updateFirstRunActions()
    updateFactsBar()
    const quick = el('quick-graphics-body')
    if (quick) quick.classList.toggle('playing', isPlaying())
    if (!state.process?.active || state.process.kind !== 'shaders') updateShaderDrawer()
    const note = el('tier-note')
    if (note) {
      const tier = state.config.launch?.profileTier ?? 'auto'
      note.textContent = TIER_CHIPS.find(c => c.id === tier)?.hint ?? ''
      for (const b of document.querySelectorAll<HTMLElement>('.tier-chip')) {
        const active = b.dataset.tier === tier
        b.setAttribute('aria-checked', String(active))
        b.tabIndex = active ? 0 : -1
      }
    }
  },
}

export {
  ingestLogMetrics,
  playPage,
  resetLiveMetrics,
  updateFactsBar,
  playHeading,
  updateQuickGraphics,
  updateShaderDrawer,
}
