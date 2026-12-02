<template>
  <section class="evidence-panel" data-testid="evidence-panel">
    <header class="evidence-head">
      <div>
        <h3>虫害补拍取证单</h3>
        <p class="page-desc">
          {{ summary?.caseNo }} · {{ caseItem?.plot }} · 原观察 {{ caseItem?.observation_no }}
          · 观察人 {{ caseItem?.observer }} · 领取人 {{ caseItem?.receiver }}
        </p>
      </div>
      <div class="evidence-badges">
        <span class="badge" :class="permissionClass" data-testid="camera-permission">
          相机：{{ summary?.permission }}
        </span>
        <span class="badge" data-testid="patrol-badge">
          现场巡查 {{ summary?.patrolNo }}：{{ summary?.patrolStatus }}
        </span>
        <span class="badge" :class="{ warn: (summary?.missing.length ?? 0) > 0 }" data-testid="missing-badge">
          仍缺：{{ summary?.missing.length ? summary?.missing.join('、') : '无' }}
        </span>
      </div>
    </header>

    <div class="evidence-banner" data-testid="failure-reason">
      <strong>最初权限失败：</strong>{{ summary?.initialFailureReason || '无记录' }}
      <br />
      <strong>最近一次失败：</strong>{{ summary?.failureReason || '无' }}
    </div>

    <div class="evidence-actions">
      <button class="btn primary" type="button" data-testid="restore-camera" @click="restore">
        恢复相机权限
      </button>
      <button class="btn ghost" type="button" data-testid="deny-camera" @click="deny">
        拒绝相机权限
      </button>
      <button class="btn" type="button" data-testid="retransmit-observation" @click="retransmit">
        重传原观察
      </button>
      <button class="btn" type="button" data-testid="close-case" @click="closeCaseAction">
        销项取证单
      </button>
      <span v-if="feedback" class="evidence-feedback" :class="{ error: feedbackError }" data-testid="evidence-feedback">
        {{ feedback }}
      </span>
    </div>

    <div class="slot-grid">
      <article
        v-for="slot in slots"
        :key="slot.name"
        class="slot-card"
        :data-testid="`slot-${slot.name}`"
        :data-receipt="slot.value.receipt"
      >
        <header class="slot-head">
          <strong>{{ slot.name }}</strong>
          <span class="badge" :class="{ warn: slot.value.receipt !== 'delivered' }" :data-testid="`slot-status-${slot.name}`">
            {{ receiptLabel[slot.value.receipt] }}
          </span>
        </header>
        <dl class="slot-facts">
          <dt>原观察时刻</dt>
          <dd data-testid="slot-time">{{ slot.value.captured_at || '—' }}</dd>
          <dt>领取人</dt>
          <dd data-testid="slot-reporter">{{ slot.value.reporter || '—' }}</dd>
          <dt>来源</dt>
          <dd>{{ slot.value.source || '—' }}</dd>
          <dt>诊断</dt>
          <dd>{{ slot.value.diagnosis || '—' }}</dd>
          <dt>核查</dt>
          <dd>{{ slot.value.check }}{{ slot.value.check_note ? `：${slot.value.check_note}` : '' }}</dd>
          <dt>失败原因</dt>
          <dd class="error-text" data-testid="slot-error">{{ slot.value.last_error || '—' }}</dd>
        </dl>
        <img
          v-if="slot.value.photo_data"
          class="slot-photo"
          :src="slot.value.photo_data"
          :alt="`${slot.name}证据照片`"
          :data-testid="`slot-photo-${slot.name}`"
        />
        <p v-else class="slot-empty">本机尚无这张照片</p>
        <div class="slot-actions">
          <button class="link" type="button" :data-testid="`capture-${slot.name}`" @click="capture(slot.name)">
            续拍并提交
          </button>
          <label class="link file-link">
            选手机照片
            <input type="file" accept="image/*" :data-testid="`file-${slot.name}`" @change="pickFile($event, slot.name)" />
          </label>
          <button
            v-if="slot.name === '叶背'"
            class="link"
            type="button"
            data-testid="handover-offline"
            @click="handover"
          >
            接收离线手机照片
          </button>
          <button
            class="link"
            type="button"
            :data-testid="`fail-${slot.name}`"
            @click="fail(slot.name)"
          >
            模拟传送失败
          </button>
          <button
            class="link"
            type="button"
            :data-testid="`retry-${slot.name}`"
            @click="retry(slot.name)"
          >
            重试传送
          </button>
        </div>
      </article>
    </div>

    <form class="evidence-form" @submit.prevent="registerPatrol">
      <h4>现场巡查 / 叶背核查</h4>
      <label>
        <span>现场巡查号</span>
        <input v-model="patrolNo" data-testid="patrol-no" placeholder="班长手上的现场号" />
      </label>
      <label>
        <span>原观察号</span>
        <input v-model="patrolObservationNo" data-testid="patrol-observation-no" />
      </label>
      <button class="btn" type="submit" data-testid="register-patrol">登记现场巡查</button>
      <button class="btn" type="button" data-testid="register-patrol-existing" @click="registerExistingPatrol">用班长现场号继续</button>
      <button class="btn" type="button" data-testid="reopen-patrol" @click="reopenPatrolAction">恢复现场巡查办理</button>
      <button class="btn" type="button" data-testid="mark-checked" @click="markChecked">记录叶背实查</button>
      <button class="btn" type="button" data-testid="deliver-check" @click="deliverCheck">补传叶背实查结果</button>
      <button class="btn" type="button" data-testid="claim-back" @click="claimBack">从原取证单领叶背核查</button>
    </form>

    <table v-if="inspections.length" class="data-table evidence-table">
      <thead>
        <tr><th>核查单</th><th>部位</th><th>来源</th><th>状态</th><th>领取人</th><th>实查结果</th><th>补传次数</th></tr>
      </thead>
      <tbody>
        <tr v-for="item in inspections" :key="item.id" :data-testid="`inspection-${item.id}`">
          <td>{{ item.inspection_no }}</td>
          <td>{{ item.slot }}</td>
          <td>{{ item.kind }}</td>
          <td>{{ item.status }}</td>
          <td>{{ item.claimed_by || '—' }}</td>
          <td>{{ item.result || '—' }}</td>
          <td>{{ item.deliveries }}</td>
        </tr>
      </tbody>
    </table>

    <details class="evidence-history" open>
      <summary>取证单流转记录（{{ caseItem?.history.length ?? 0 }}）</summary>
      <ol>
        <li v-for="(item, index) in caseItem?.history" :key="index">
          <span class="history-time">{{ item.at }}</span>
          <strong>{{ item.action }}</strong>
          <span>{{ item.detail }}</span>
        </li>
      </ol>
    </details>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  cameraPermission,
  captureSlot,
  caseForPestEntry,
  claimInspection,
  closeCase,
  deliverInspectionResult,
  denyCamera,
  failDelivery,
  handoverOfflinePhoto,
  loadEvidence,
  markFieldChecked,
  registerFieldPatrol,
  reopenPatrol as reopenPatrolService,
  restoreCamera,
  retransmitObservation,
  retryDelivery,
} from '@/api/evidence-service'
import { photoFromInput, simulatedPhoto, type PhotoPayload } from '@/data/photo-utils'
import type { EvidenceCase, EvidenceSlotName, SlotReceipt } from '@/data/evidence-types'

const props = defineProps<{ entryId: number }>()

const receiptLabel: Record<SlotReceipt, string> = {
  missing: '仍缺',
  text: '仅文字',
  local: '本机留存待传',
  failed: '传送失败待重试',
  delivered: '已送达',
}

const SLOT_NAMES: EvidenceSlotName[] = ['叶面', '叶背', '根颈']
const feedback = ref('')
const feedbackError = ref(false)
const patrolNo = ref('')
const patrolObservationNo = ref('')
const version = ref(0)

const caseItem = computed<EvidenceCase | undefined>(() => {
  void version.value
  return caseForPestEntry(props.entryId)
})

const slots = computed(() =>
  SLOT_NAMES.map((name) => ({
    name,
    value: caseItem.value?.slots[name] ?? {
      slot: name,
      receipt: 'missing' as SlotReceipt,
      source: '' as const,
      captured_at: '',
      reporter: '',
      photo_name: '',
      photo_data: '',
      diagnosis: '',
      delivered_at: '',
      photo_entry_id: null,
      check: '未核查' as const,
      check_note: '',
      inspection_no: '',
      inspection_delivered_at: '',
      last_error: '',
      attempts: 0,
      updated_at: '',
    },
  })),
)

const inspections = computed(() => {
  void version.value
  const current = caseItem.value
  if (!current) return []
  return loadEvidence().inspections.filter((item) => item.case_no === current.case_no)
})

const summary = computed(() => {
  void version.value
  const current = caseItem.value
  if (!current) return null
  const store = loadEvidence()
  const inspections = store.inspections.filter((item) => item.case_no === current.case_no)
  return {
    caseNo: current.case_no,
    permission: current.permission === 'granted' ? '已恢复' : '已拒绝',
    failureReason: current.failure_reason,
    initialFailureReason: current.initial_failure_reason || current.failure_reason,
    missing: SLOT_NAMES.filter(
      (name) =>
        (current.required_slots ?? []).includes(name) &&
        (current.slots[name]?.receipt !== 'delivered' || !current.slots[name]?.photo_data),
    ),
    patrolNo: current.patrol_no || '未登记',
    patrolStatus: current.patrol_status,
  }
})

const permissionClass = computed(() => (summary.value?.permission === '已恢复' ? 'ok' : 'warn'))

function refresh(message = '', ok = true) {
  version.value += 1
  feedback.value = message
  feedbackError.value = !ok
}

function run(action: () => { ok: boolean; message: string }) {
  const result = action()
  refresh(result.message, result.ok)
}

function restore() {
  if (!caseItem.value) return
  patrolNo.value = patrolNo.value || caseItem.value.patrol_no
  run(restoreCamera)
}

function deny() {
  run(() => denyCamera())
}

function capture(slot: EvidenceSlotName) {
  if (!caseItem.value) return
  if (cameraPermission() !== 'granted') {
    // 权限尚未恢复：只把照片保存在本机，原因写回取证单和虫害观测页面。
    const result = captureSlot(caseItem.value.case_no, slot, {
      photo: simulatedPhoto(`${caseItem.value.case_no}-${slot}-相机拒绝留存`),
      reporter: caseItem.value.observer,
    })
    refresh(result.message, result.ok)
    return
  }
  run(() =>
    captureSlot(caseItem.value!.case_no, slot, {
      photo: simulatedPhoto(`${caseItem.value!.case_no}-${slot}-续拍`),
      reporter: caseItem.value!.observer,
    }),
  )
}

async function pickFile(event: Event, slot: EvidenceSlotName) {
  if (!caseItem.value) return
  try {
    const photo = await photoFromInput(event)
    if (!photo) return
    submitPhoto(slot, photo)
  } catch (error) {
    refresh(error instanceof Error ? error.message : '照片读取失败', false)
  } finally {
    const input = event.target as HTMLInputElement | null
    if (input) input.value = ''
  }
}

function submitPhoto(slot: EvidenceSlotName, photo: PhotoPayload) {
  if (!caseItem.value) return
  const result = captureSlot(caseItem.value.case_no, slot, {
    photo,
    reporter: caseItem.value.observer,
  })
  refresh(result.message, result.ok)
}

function handover() {
  if (!caseItem.value) return
  const result = handoverOfflinePhoto(caseItem.value.case_no, {
    observation_no: patrolObservationNo.value || caseItem.value.observation_no,
    reporter: '周敏',
    captured_at: '2026-09-12T09:20:00',
    diagnosis: '叶背可见虫卵',
  })
  refresh(result.message, result.ok)
}

function fail(slot: EvidenceSlotName) {
  if (!caseItem.value) return
  const result = failDelivery(caseItem.value.case_no, slot)
  refresh(result.message, result.ok)
}

function retry(slot: EvidenceSlotName) {
  if (!caseItem.value) return
  run(() => retryDelivery(caseItem.value!.case_no, slot))
}

function retransmit() {
  if (!caseItem.value) return
  run(() => retransmitObservation(caseItem.value!.case_no))
}

function registerPatrol() {
  if (!caseItem.value) return
  run(() =>
    registerFieldPatrol(caseItem.value!.case_no, {
      patrol_no: patrolNo.value,
      observation_no: patrolObservationNo.value || caseItem.value!.observation_no,
      claimed_by: caseItem.value!.receiver,
    }),
  )
}

// 照片还没送到应用时，班长用他手上已经登记的现场号直接接着办，不另造任务。
function registerExistingPatrol() {
  if (!caseItem.value) return
  run(() =>
    registerFieldPatrol(caseItem.value!.case_no, {
      patrol_no: patrolNo.value || caseItem.value!.patrol_no,
      observation_no:
        patrolObservationNo.value || caseItem.value!.patrol_observation_no || caseItem.value!.observation_no,
      claimed_by: caseItem.value!.receiver,
    }),
  )
}

function reopenPatrolAction() {
  if (!caseItem.value) return
  run(() => reopenPatrolService(caseItem.value!.case_no))
}

function markChecked() {
  if (!caseItem.value) return
  run(() =>
    markFieldChecked(caseItem.value!.case_no, {
      result: '叶背实查确认虫卵，班长现场已核查',
      claimed_by: caseItem.value!.receiver,
    }),
  )
}

function deliverCheck() {
  if (!caseItem.value) return
  run(() => deliverInspectionResult(caseItem.value!.case_no))
}

function claimBack() {
  if (!caseItem.value) return
  run(() => claimInspection(caseItem.value!.case_no, '叶背', '周敏'))
}

function closeCaseAction() {
  if (!caseItem.value) return
  run(() => closeCase(caseItem.value!.case_no))
}

onMounted(() => {
  patrolNo.value = caseItem.value?.patrol_no ?? ''
  patrolObservationNo.value = caseItem.value?.observation_no ?? ''
})
</script>

<style scoped>
.evidence-panel {
  margin-top: 28px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
  padding: 16px;
}
.evidence-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-start;
}
.evidence-head h3 {
  margin: 0 0 4px;
}
.evidence-badges {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.badge {
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  background: #e6ede7;
  color: #173c32;
}
.badge.ok {
  background: #dce9cc;
}
.badge.warn {
  background: #fde8d3;
  color: #8a4b10;
}
.evidence-banner {
  margin: 12px 0;
  padding: 10px 12px;
  border-left: 3px solid #ab6e29;
  background: #fbf4ea;
  font-size: 13px;
  line-height: 1.6;
}
.evidence-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 14px;
}
.evidence-feedback {
  font-size: 13px;
  color: #175849;
}
.evidence-feedback.error {
  color: #b42318;
}
.slot-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 12px;
}
.slot-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
  background: #fbfcfa;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.slot-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.slot-facts {
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 4px 8px;
  margin: 0;
  font-size: 12px;
}
.slot-facts dt {
  color: var(--muted);
}
.slot-facts dd {
  margin: 0;
  word-break: break-word;
}
.slot-photo {
  width: 100%;
  max-height: 150px;
  object-fit: contain;
  background: #eef3ea;
  border-radius: 8px;
}
.slot-empty {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
.slot-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  border-top: 1px solid var(--border);
  padding-top: 8px;
}
.file-link {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}
.file-link input {
  display: none;
}
.evidence-form {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;
  padding: 12px;
  border: 1px dashed var(--border);
  border-radius: 10px;
}
.evidence-form h4 {
  width: 100%;
  margin: 0;
}
.evidence-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
}
.evidence-form input {
  border: 1px solid #9eafa4;
  border-radius: 6px;
  padding: 6px 8px;
  font: inherit;
  color: #192e27;
}
.evidence-table {
  margin-top: 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
}
.evidence-history {
  margin-top: 14px;
  font-size: 13px;
}
.evidence-history ol {
  margin: 8px 0 0;
  padding-left: 20px;
}
.evidence-history li {
  margin-bottom: 4px;
}
.history-time {
  color: var(--muted);
  margin-right: 8px;
  font-size: 12px;
}
</style>
