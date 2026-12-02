import { listRows, saveRows } from '@/data/local-store'
import { simulatedPhoto, type PhotoPayload } from '@/data/photo-utils'
import type { EntryRow } from '@/data/types'
import type {
  EvidenceCase,
  EvidenceHistory,
  EvidenceResult,
  EvidenceSlotName,
  EvidenceStore,
  InspectionRecord,
  SlotEvidence,
  SlotReceipt,
} from '@/data/evidence-types'

// 虫害补拍取证单的本地数据：权限、材料、巡查、补传和销项都只落本机。
// 关键约束：同一取证单只有一份叶背核查；重传不会造新任务；文字不能替代照片销项。

const STORAGE_KEY = 'nursery-marker:evidence'
const CAMERA_KEY = 'nursery-marker:camera-permission'

export const SLOT_NAMES: EvidenceSlotName[] = ['叶面', '叶背', '根颈']

const RECEIPT_LABEL: Record<SlotReceipt, string> = {
  missing: '仍缺',
  text: '仅文字',
  local: '本机留存待传',
  failed: '传送失败待重试',
  delivered: '已送达',
}

export const RECEIPT_TEXT: Record<SlotReceipt, string> = RECEIPT_LABEL

function now(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function dateOnly(value: string): string {
  return value.slice(0, 10)
}

function emptySlot(slot: EvidenceSlotName): SlotEvidence {
  return {
    slot,
    receipt: 'missing',
    source: '',
    captured_at: '',
    reporter: '',
    photo_name: '',
    photo_data: '',
    diagnosis: '',
    delivered_at: '',
    photo_entry_id: null,
    check: '未核查',
    check_note: '',
    inspection_no: '',
    inspection_delivered_at: '',
    last_error: '',
    attempts: 0,
    updated_at: '',
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function seedCase(): EvidenceCase {
  const slots: Record<EvidenceSlotName, SlotEvidence> = {
    叶面: emptySlot('叶面'),
    叶背: {
      ...emptySlot('叶背'),
      receipt: 'text',
      source: '离线手机',
      captured_at: '2026-09-12T09:20:00',
      reporter: '周敏',
      diagnosis: '叶背可见虫卵（初报仅有文字，照片仍在离线手机）',
      updated_at: '2026-09-12T09:21:00',
    },
    根颈: emptySlot('根颈'),
  }
  return {
    case_no: 'PEST-0004',
    observation_no: 'PEST-0004',
    pest_entry_id: 4,
    plot: 'P15',
    observed_at: '2026-09-12T09:20:00',
    observer: '周敏',
    receiver: '李强',
    required_slots: ['叶面', '叶背', '根颈'],
    permission: 'denied',
    permission_changed_at: '2026-09-12T09:20:30',
    failure_reason: '相机权限被拒：P15 叶片补证时无法打开相机，叶背照片未能随首次观测送达',
    failure_at: '2026-09-12T09:21:00',
    initial_failure_reason:
      '相机权限被拒：P15 叶片补证时无法打开相机，叶背照片未能随首次观测送达',
    patrol_no: 'XU-0719',
    patrol_number_source: '现场',
    patrol_registered: false,
    patrol_status: '待登记',
    patrol_claimed_by: '李强',
    patrol_observation_no: 'PEST-0004',
    observation_delivered_at: '',
    slots,
    history: [
      {
        at: '2026-09-12T09:20:30',
        action: '相机权限被拒',
        detail: 'P15 叶片补证无法打开相机，照片留待恢复后补拍',
      },
      {
        at: '2026-09-12T09:21:00',
        action: '首次观测只收到文字',
        detail: '离线手机已拍叶背虫卵，照片与原观察时刻仍在本机，尚未送达应用',
      },
      {
        at: '2026-09-12T15:40:00',
        action: '线上待补办理生成',
        detail: '应用按叶面、叶背各生成一份线上补拍待办；班长的现场巡查尚未登记',
      },
    ],
    closed_at: '',
  }
}

function seedInspections(): InspectionRecord[] {
  return [
    {
      id: 1,
      inspection_no: 'BZ-0004-叶面',
      case_no: 'PEST-0004',
      observation_no: 'PEST-0004',
      slot: '叶面',
      kind: '线上待补办理',
      status: '待领取',
      claimed_by: '',
      claimed_at: '',
      checked_at: '',
      result: '',
      source: '线上',
      delivered_at: '',
      deliveries: 0,
      last_error: '',
    },
    {
      id: 2,
      inspection_no: 'BZ-0004-叶背',
      case_no: 'PEST-0004',
      observation_no: 'PEST-0004',
      slot: '叶背',
      kind: '线上待补办理',
      status: '待领取',
      claimed_by: '',
      claimed_at: '',
      checked_at: '',
      result: '',
      source: '线上',
      delivered_at: '',
      deliveries: 0,
      last_error: '',
    },
  ]
}

export function seedEvidence(): EvidenceStore {
  return { cases: [seedCase()], inspections: seedInspections() }
}

function readStore(): EvidenceStore {
  const fallback = seedEvidence()
  if (typeof window === 'undefined' || !window.localStorage) return fallback
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as EvidenceStore
    return {
      cases: Array.isArray(parsed.cases) ? parsed.cases : fallback.cases,
      inspections: Array.isArray(parsed.inspections) ? parsed.inspections : fallback.inspections,
    }
  } catch {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
}

let cache: EvidenceStore | null = null

export function loadEvidence(): EvidenceStore {
  if (cache === null) cache = readStore()
  return cache
}

function persist(store: EvidenceStore): void {
  cache = store
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  }
}

export function resetEvidence(): EvidenceStore {
  const store = seedEvidence()
  persist(store)
  return store
}

function log(caseItem: EvidenceCase, action: string, detail: string): void {
  const entry: EvidenceHistory = { at: now(), action, detail }
  caseItem.history = [...(caseItem.history ?? []), entry]
}

function syncPestNote(caseItem: EvidenceCase): void {
  const rows = listRows('pest')
  const index = rows.findIndex((row) => Number(row.id) === caseItem.pest_entry_id)
  if (index < 0) return
  const missing = missingSlots(caseItem)
  const note = [
    `取证单 ${caseItem.case_no}`,
    `相机${caseItem.permission === 'granted' ? '已恢复' : '被拒'}`,
    `仍缺：${missing.length ? missing.join('、') : '无'}`,
    caseItem.failure_reason ? `最近原因：${caseItem.failure_reason}` : '',
    `现场巡查 ${caseItem.patrol_no}（${caseItem.patrol_status}）`,
  ]
    .filter(Boolean)
    .join('；')
  if (rows[index]['附注'] === note) return
  const next = [...rows]
  next[index] = { ...rows[index], 附注: note }
  saveRows('pest', next)
}

function mutate(caseNo: string, updater: (caseItem: EvidenceCase, store: EvidenceStore) => EvidenceResult): EvidenceResult {
  const store = clone(loadEvidence())
  const caseItem = store.cases.find((item) => item.case_no === caseNo)
  if (!caseItem) {
    return { ok: false, message: `没有找到取证单 ${caseNo}` }
  }
  const result = updater(caseItem, store)
  if (result.ok || result.persist) {
    persist(store)
    // 失败原因同步回虫害观测页面，刷新、重开都还在。
    syncPestNote(caseItem)
  }
  return result
}

export function findCase(caseNo: string): EvidenceCase | undefined {
  return loadEvidence().cases.find((item) => item.case_no === caseNo)
}

export function casesForPestEntry(entryId: number): EvidenceCase[] {
  return loadEvidence().cases.filter((item) => item.pest_entry_id === entryId)
}

export function caseForPestEntry(entryId: number): EvidenceCase | undefined {
  return casesForPestEntry(entryId)[0]
}

export function caseSummary(entryId: number): {
  caseNo: string
  permission: string
  failureReason: string
  initialFailureReason: string
  missing: string[]
  slots: { slot: EvidenceSlotName; status: string; receipt: SlotReceipt }[]
  patrolNo: string
  patrolStatus: string
  inspections: string[]
  photoCount: number
  resultCount: number
  history: EvidenceHistory[]
} | null {
  const caseItem = caseForPestEntry(entryId)
  if (!caseItem) return null
  const store = loadEvidence()
  const inspections = store.inspections.filter((item) => item.case_no === caseItem.case_no)
  return {
    caseNo: caseItem.case_no,
    permission: caseItem.permission === 'granted' ? '已恢复' : '已拒绝',
    failureReason: caseItem.failure_reason,
    initialFailureReason: caseItem.initial_failure_reason || caseItem.failure_reason,
    missing: missingSlots(caseItem),
    slots: SLOT_NAMES.map((slot) => ({
      slot,
      status: RECEIPT_LABEL[caseItem.slots[slot]?.receipt ?? 'missing'],
      receipt: caseItem.slots[slot]?.receipt ?? 'missing',
    })),
    patrolNo: caseItem.patrol_no,
    patrolStatus: caseItem.patrol_status,
    inspections: inspections.map((item) => `${item.inspection_no}（${item.kind}·${item.status}）`),
    photoCount: SLOT_NAMES.filter((slot) => caseItem.slots[slot]?.receipt === 'delivered').length,
    // 叶背追查结果只认现场巡查这一份，线上待办接续归档不算第二份。
    resultCount: inspections.filter(
      (item) => item.slot === '叶背' && item.kind === '现场巡查' && item.status === '已补传',
    ).length,
    history: caseItem.history,
  }
}

export function missingSlots(caseItem: EvidenceCase): EvidenceSlotName[] {
  return SLOT_NAMES.filter(
    (slot) =>
      (caseItem.required_slots ?? []).includes(slot) &&
      (caseItem.slots[slot]?.receipt !== 'delivered' || !caseItem.slots[slot]?.photo_data),
  )
}

// ---------- 相机权限 ----------

export function cameraPermission(): 'denied' | 'granted' {
  if (typeof window === 'undefined' || !window.localStorage) return 'denied'
  return window.localStorage.getItem(CAMERA_KEY) === 'granted' ? 'granted' : 'denied'
}

function rememberPermission(permission: 'denied' | 'granted'): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(CAMERA_KEY, permission)
  }
}

// 恢复相机：权限记为已恢复，并把离线手机里本机留存的照片重新送出。
export function restoreCamera(): EvidenceResult {
  rememberPermission('granted')
  const store = clone(loadEvidence())
  const delivered: string[] = []
  for (const caseItem of store.cases) {
    caseItem.permission = 'granted'
    caseItem.permission_changed_at = now()
    log(caseItem, '相机权限恢复', '恢复续拍入口；本机留存的离线照片开始重送')
    for (const slot of SLOT_NAMES) {
      const evidence = caseItem.slots[slot]
      if (evidence && (evidence.receipt === 'local' || evidence.receipt === 'failed') && evidence.photo_data) {
        deliverSlot(caseItem, slot, store)
        if (caseItem.slots[slot].receipt === 'delivered') delivered.push(slot)
      }
    }
  }
  persist(store)
  return {
    ok: true,
    message: delivered.length
      ? `相机权限已恢复，本机留存照片已送出：${delivered.join('、')}`
      : '相机权限已恢复，可继续补拍未完成的取证项',
  }
}

export function denyCamera(reason = '相机权限被拒，照片留待恢复后补拍'): EvidenceResult {
  rememberPermission('denied')
  const store = clone(loadEvidence())
  for (const caseItem of store.cases) {
    caseItem.permission = 'denied'
    caseItem.permission_changed_at = now()
    caseItem.failure_reason = reason
    caseItem.failure_at = now()
    log(caseItem, '相机权限被拒', reason)
  }
  persist(store)
  return { ok: true, message: reason }
}

// ---------- 照片送达 ----------

function photoEntryId(): number {
  const rows = listRows('photo')
  return Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
}

function upsertPhotoEntry(caseItem: EvidenceCase, slot: EvidenceSlotName, evidence: SlotEvidence): number {
  const rows = listRows('photo')
  const description = `${caseItem.plot} ${slot}补证照片，取证单 ${caseItem.case_no}，原观察 ${caseItem.observation_no}`
  const fields: Record<string, string> = {
    拍摄日期: dateOnly(evidence.captured_at || caseItem.observed_at),
    拍摄对象: `${caseItem.plot} ${slot}`,
    照片描述: `${evidence.diagnosis || `${slot}补证`}（${description}）`,
    存储位置: evidence.photo_name || '本机相册',
    登记编号: `${caseItem.case_no}-${slot}`,
    负责人: evidence.reporter || caseItem.observer,
    附注: `原观察时刻 ${evidence.captured_at || caseItem.observed_at}；来源 ${evidence.source || '现场补拍'}；照片随取证单送达`,
  }
  const existing = evidence.photo_entry_id
    ? rows.find((row) => Number(row.id) === evidence.photo_entry_id)
    : undefined
  if (existing) {
    const updated: EntryRow = { ...existing, ...fields, abnormal: false }
    saveRows('photo', rows.map((row) => (Number(row.id) === Number(existing.id) ? updated : row)))
    return Number(existing.id)
  }
  const duplicate = rows.find((row) => row['登记编号'] === fields['登记编号'])
  if (duplicate) {
    const updated: EntryRow = { ...duplicate, ...fields, abnormal: false }
    saveRows('photo', rows.map((row) => (Number(row.id) === Number(duplicate.id) ? updated : row)))
    return Number(duplicate.id)
  }
  const id = photoEntryId()
  const entry: EntryRow = {
    id,
    ...Object.fromEntries(
      ['拍摄日期', '拍摄对象', '照片描述', '存储位置', '登记编号', '负责人', '附注'].map((field) => [
        field,
        fields[field] ?? '',
      ]),
    ),
    status: '待确认',
    pending: true,
    abnormal: false,
  }
  saveRows('photo', [...rows, entry])
  return id
}

function finishInspectionForSlot(caseItem: EvidenceCase, slot: EvidenceSlotName, store: EvidenceStore): void {
  const fieldForSlot = store.inspections.some(
    (item) => item.case_no === caseItem.case_no && item.slot === slot && item.kind === '现场巡查',
  )
  for (const inspection of store.inspections) {
    if (inspection.case_no !== caseItem.case_no || inspection.slot !== slot) continue
    // 现场巡查的实查结果要单独补传；照片送达不能替它算完成。
    if (inspection.kind === '现场巡查') continue
    if (inspection.kind === '线上待补办理' && inspection.status !== '已补传') {
      // 叶背已由现场巡查接续时，线上待办只做归档，不能再产出一份追查结果。
      inspection.status = fieldForSlot ? '已由现场巡查接续' : '已补传'
      inspection.delivered_at = now()
    }
  }
}

function deliverSlot(caseItem: EvidenceCase, slot: EvidenceSlotName, store: EvidenceStore): void {
  const evidence = caseItem.slots[slot]
  if (!evidence || !evidence.photo_data) {
    evidence.receipt = 'missing'
    evidence.last_error = '没有可送达的照片，留待补'
    return
  }
  const id = upsertPhotoEntry(caseItem, slot, evidence)
  evidence.photo_entry_id = id
  evidence.receipt = 'delivered'
  evidence.delivered_at = now()
  evidence.last_error = ''
  evidence.updated_at = evidence.delivered_at
  // 这张照片自己的失败原因随送达清掉；别处（其他部位）的失败原因继续保留。
  const failedSlots = SLOT_NAMES.filter(
    (name) => name !== slot && (caseItem.slots[name]?.receipt === 'failed' || caseItem.slots[name]?.receipt === 'local'),
  )
  const failedText = failedSlots.map((name) => caseItem.slots[name]?.last_error).filter(Boolean).join('；')
  if (caseItem.failure_reason.startsWith(`${slot}照片传送失败`)) {
    caseItem.failure_reason = failedText || '无（此前失败已随重试送达解除）'
  }
  finishInspectionForSlot(caseItem, slot, store)
  log(caseItem, `${slot}照片送达`, `照片记录 #${id}，保持原观察时刻 ${evidence.captured_at || caseItem.observed_at}，领取人 ${evidence.reporter || caseItem.observer}`)
}

export type CaptureInput = {
  photo?: PhotoPayload
  reporter?: string
  captured_at?: string
  diagnosis?: string
}

// 权限恢复后在手机上续拍并提交；没有真实文件时用本机示例照片占位，仍是实际图片。
export function captureSlot(caseNo: string, slot: EvidenceSlotName, input: CaptureInput = {}): EvidenceResult {
  const photo = input.photo ?? simulatedPhoto(`${caseNo}-${slot}-续拍`)
  return mutate(caseNo, (caseItem, store) => {
    const evidence = caseItem.slots[slot] ?? emptySlot(slot)
    evidence.receipt = 'local'
    evidence.source = '现场补拍'
    evidence.photo_name = photo.name
    evidence.photo_data = photo.data
    evidence.reporter = input.reporter?.trim() || caseItem.observer
    // 续拍沿用该次观察的原时刻，不清空本地已存的照片。
    evidence.captured_at = input.captured_at?.trim() || evidence.captured_at || caseItem.observed_at
    evidence.diagnosis = input.diagnosis?.trim() || evidence.diagnosis || `${slot}补拍照片`
    evidence.updated_at = now()
    evidence.last_error = ''
    caseItem.slots[slot] = evidence
    log(caseItem, `${slot}本机留存`, `续拍照片 ${photo.name} 已保存在本机，等待送达`)
    if (caseItem.permission !== 'granted') {
      caseItem.failure_reason = '相机权限仍被拒绝，照片只留在本机，留待恢复后续传'
      caseItem.failure_at = now()
      return { ok: false, persist: true, message: '相机权限仍被拒绝，照片已在本机留存，恢复后再传' }
    }
    deliverSlot(caseItem, slot, store)
    return { ok: true, message: `${slot}补拍照片已从手机提交` }
  })
}

// 离线手机把照片和原观察号交到班长手上：班长代为登记，仍保留原时刻与原领取人。
export function handoverOfflinePhoto(
  caseNo: string,
  input: CaptureInput & { observation_no?: string },
): EvidenceResult {
  const photo = input.photo ?? simulatedPhoto(`${caseNo}-叶背-离线手机`)
  return mutate(caseNo, (caseItem, store) => {
    if (input.observation_no?.trim() && input.observation_no.trim() !== caseItem.observation_no) {
      return { ok: false, message: `观察号 ${input.observation_no.trim()} 与取证单的原观察 ${caseItem.observation_no} 不一致，不能并到这张取证单` }
    }
    const evidence = caseItem.slots['叶背'] ?? emptySlot('叶背')
    evidence.receipt = 'local'
    evidence.source = '离线手机'
    evidence.photo_name = photo.name
    evidence.photo_data = photo.data
    evidence.reporter = input.reporter?.trim() || evidence.reporter || caseItem.observer
    evidence.captured_at = input.captured_at?.trim() || evidence.captured_at || caseItem.observed_at
    evidence.diagnosis = input.diagnosis?.trim() || '叶背可见虫卵'
    evidence.updated_at = now()
    evidence.last_error = ''
    caseItem.slots['叶背'] = evidence
    caseItem.observation_no = caseItem.observation_no || input.observation_no || caseItem.case_no
    log(caseItem, '接收离线手机材料', `叶背照片 ${photo.name} 与观察 ${caseItem.observation_no} 由 ${caseItem.receiver} 接收，保持原时刻 ${evidence.captured_at}`)
    // 相机已恢复时，离线照片随交接直接送到应用；未恢复则先留本机，等恢复后续传。
    if (caseItem.permission === 'granted') {
      deliverSlot(caseItem, '叶背', store)
      return { ok: true, message: `离线手机照片已送达，保留原观察 ${caseItem.observation_no} 与原时刻 ${evidence.captured_at}` }
    }
    return { ok: true, message: `已接收离线手机照片并留存本机，保持原观察 ${caseItem.observation_no} 与原时刻 ${evidence.captured_at}，相机恢复后送达` }
  })
}

// 明确的一次失败：记录原因并同步到虫害观测页面，本地资料不丢。
export function failDelivery(caseNo: string, slot: EvidenceSlotName, reason = '网络中断，照片传送失败'): EvidenceResult {
  return mutate(caseNo, (caseItem) => {
    const evidence = caseItem.slots[slot]
    if (!evidence || !evidence.photo_data) {
      return { ok: false, persist: true, message: `${slot}没有本机留存照片，留待补拍` }
    }
    evidence.receipt = 'failed'
    evidence.attempts += 1
    evidence.last_error = reason
    evidence.updated_at = now()
    caseItem.failure_reason = `${slot}照片传送失败：${reason}；照片仍保存在本机，重试时保留原资料`
    caseItem.failure_at = now()
    log(caseItem, `${slot}照片传送失败`, reason)
    return { ok: false, persist: true, message: `${slot}照片传送失败，已记录原因，本地照片保留待重试` }
  })
}

export function retryDelivery(caseNo: string, slot: EvidenceSlotName): EvidenceResult {
  return mutate(caseNo, (caseItem, store) => {
    const evidence = caseItem.slots[slot]
    if (!evidence || !evidence.photo_data) {
      return { ok: false, message: `${slot}没有可重试的本地照片，留待补拍` }
    }
    deliverSlot(caseItem, slot, store)
    if (evidence.receipt !== 'delivered') {
      return { ok: false, message: `${slot}仍未送达，照片保留在本机待补` }
    }
    return { ok: true, message: `${slot}照片已重试送达，原时刻与原领取人保持不变` }
  })
}

// ---------- 原观察重传 ----------

export function retransmitObservation(caseNo: string): EvidenceResult {
  return mutate(caseNo, (caseItem) => {
    caseItem.observation_delivered_at = now()
    log(caseItem, '重传原观察', `原观察 ${caseItem.observation_no} 重传，未新建虫害观测`)
    return { ok: true, message: `原观察 ${caseItem.observation_no} 已重传，观察沿用原时刻 ${caseItem.observed_at}` }
  })
}

// ---------- 现场巡查 / 核查 ----------

function inspectionsFor(store: EvidenceStore, caseNo: string, slot?: EvidenceSlotName): InspectionRecord[] {
  return store.inspections.filter(
    (item) => item.case_no === caseNo && (slot ? item.slot === slot : true),
  )
}

function nextInspectionId(store: EvidenceStore): number {
  return Math.max(0, ...store.inspections.map((item) => item.id)) + 1
}

// 班长登记现场巡查：沿用他手上同一个现场巡查号，原观察号必须对得上。
export function registerFieldPatrol(
  caseNo: string,
  input: { patrol_no?: string; observation_no?: string; claimed_by?: string },
): EvidenceResult {
  return mutate(caseNo, (caseItem, store) => {
    const patrolNo = input.patrol_no?.trim() || caseItem.patrol_no
    if (!patrolNo) {
      return { ok: false, message: '现场巡查号缺失，不能另起任务，请交回班长手上的现场号' }
    }
    if (caseItem.patrol_number_source === '临时' && patrolNo !== caseItem.patrol_no) {
      return { ok: false, message: `临时号 ${caseItem.patrol_no} 不能替换现场号 ${patrolNo}，请用现场巡查号继续` }
    }
    const observationNo = input.observation_no?.trim() || caseItem.patrol_observation_no || caseItem.observation_no
    if (observationNo !== caseItem.observation_no) {
      return { ok: false, message: `观察号 ${observationNo} 与这张取证单的原观察 ${caseItem.observation_no} 不一致，不能另造任务` }
    }
    caseItem.patrol_no = patrolNo
    caseItem.patrol_number_source = '现场'
    caseItem.patrol_observation_no = observationNo
    caseItem.patrol_registered = true
    caseItem.patrol_status = caseItem.patrol_status === '待登记' ? '已登记待实查' : caseItem.patrol_status
    // 现场已做叶背核查：接管线上叶背待办，不再新造同一个任务。
    const onlineBack = inspectionsFor(store, caseNo, '叶背').find((item) => item.kind === '线上待补办理' && item.status !== '已补传')
    if (onlineBack) {
      onlineBack.status = '已由现场巡查接续'
    }
    const existing = inspectionsFor(store, caseNo, '叶背').find((item) => item.kind === '现场巡查')
    if (!existing) {
      const inspection: InspectionRecord = {
        id: nextInspectionId(store),
        inspection_no: `${patrolNo}-叶背`,
        case_no: caseNo,
        observation_no: observationNo,
        slot: '叶背',
        kind: '现场巡查',
        status: '已领取',
        claimed_by: input.claimed_by?.trim() || caseItem.receiver,
        claimed_at: now(),
        checked_at: '',
        result: '',
        source: '现场巡查',
        delivered_at: '',
        deliveries: 0,
        last_error: '',
      }
      store.inspections.push(inspection)
      log(caseItem, '现场巡查登记', `沿用现场号 ${patrolNo}，原观察 ${observationNo}，叶背核查由 ${inspection.claimed_by} 领取`)
      return { ok: true, message: `现场巡查 ${patrolNo} 已登记，叶背核查为 ${inspection.inspection_no}`, inspection_no: inspection.inspection_no }
    }
    log(caseItem, '现场巡查登记', `沿用现场号 ${patrolNo}，已有叶背核查 ${existing.inspection_no}，不重复建单`)
    return { ok: true, message: `现场巡查 ${patrolNo} 已登记，沿用原叶背核查 ${existing.inspection_no}`, inspection_no: existing.inspection_no }
  })
}

// 现场已实查、结果稍后补传：照片还没送到应用也能先把巡查办理恢复。
export function markFieldChecked(caseNo: string, input: { result?: string; claimed_by?: string } = {}): EvidenceResult {
  return mutate(caseNo, (caseItem, store) => {
    const inspection = inspectionsFor(store, caseNo, '叶背').find((item) => item.kind === '现场巡查')
    if (!inspection) {
      return { ok: false, message: '还没有登记的现场巡查，不能凭文字先关这趟' }
    }
    inspection.status = '实查完成待补传'
    inspection.checked_at = now()
    inspection.result = input.result?.trim() || inspection.result || '叶背实查确认虫卵，结果稍后补传'
    inspection.claimed_by = input.claimed_by?.trim() || inspection.claimed_by || caseItem.receiver
    caseItem.patrol_status = '已实查待补传'
    caseItem.slots['叶背'].check = '已核查'
    caseItem.slots['叶背'].check_note = inspection.result
    const photoPending = caseItem.slots['叶背'].receipt !== 'delivered'
    log(caseItem, '现场实查完成', `叶背核查 ${inspection.inspection_no} 已实查，结果稍后补传；${photoPending ? '照片尚未送达，销项仍留待补' : '照片已送达'}`)
    return {
      ok: true,
      message: `叶背实查已记录，结果稍后补传；现场号 ${caseItem.patrol_no} 保持不变${photoPending ? '；叶背照片仍缺，不能凭文字销项' : ''}`,
      inspection_no: inspection.inspection_no,
    }
  })
}

export function reopenPatrol(caseNo: string): EvidenceResult {
  return mutate(caseNo, (caseItem) => {
    if (!caseItem.patrol_no) {
      return { ok: false, message: '没有现场巡查号，不能恢复办理' }
    }
    if (!caseItem.observation_no) {
      return { ok: false, message: '原观察号缺失，不能用班长的实际观察继续' }
    }
    caseItem.patrol_registered = true
    if (caseItem.patrol_status === '待登记') caseItem.patrol_status = '已恢复办理'
    log(caseItem, '恢复现场巡查办理', `现场号 ${caseItem.patrol_no} 沿用原观察 ${caseItem.patrol_observation_no || caseItem.observation_no} 恢复，照片送达前仍可继续`)
    return { ok: true, message: `现场巡查 ${caseItem.patrol_no} 已恢复，可沿用班长已领取的实际观察 ${caseItem.patrol_observation_no || caseItem.observation_no} 继续` }
  })
}

// 从原取证单继续领叶背核查：已有就返回同一份，不再造任务。
export function claimInspection(
  caseNo: string,
  slot: EvidenceSlotName,
  claimedBy?: string,
): EvidenceResult {
  return mutate(caseNo, (caseItem, store) => {
    const existing = inspectionsFor(store, caseNo, slot).find(
      (item) => item.status === '已领取' || item.status === '实查完成待补传' || item.status === '已补传',
    )
    if (existing) {
      existing.claimed_by = claimedBy?.trim() || existing.claimed_by
      if (existing.status === '已领取' && !existing.claimed_at) existing.claimed_at = now()
      log(caseItem, `继续领取${slot}核查`, `沿用 ${existing.inspection_no}（${existing.kind}），不重复建单`)
      return { ok: true, message: `继续领取原核查 ${existing.inspection_no}，不再新建任务`, inspection_no: existing.inspection_no }
    }
    const online = inspectionsFor(store, caseNo, slot).find((item) => item.kind === '线上待补办理')
    if (online) {
      online.status = '已领取'
      online.claimed_by = claimedBy?.trim() || '周敏'
      online.claimed_at = now()
      log(caseItem, `领取线上待补${slot}`, `沿用 ${online.inspection_no}`)
      return { ok: true, message: `沿用原待补办理 ${online.inspection_no}，不再新建任务`, inspection_no: online.inspection_no }
    }
    if (!caseItem.patrol_no) {
      return { ok: false, message: `没有现场巡查号，不能领取${slot}核查` }
    }
    const inspection: InspectionRecord = {
      id: nextInspectionId(store),
      inspection_no: `${caseItem.patrol_no}-${slot}`,
      case_no: caseNo,
      observation_no: caseItem.observation_no,
      slot,
      kind: '现场巡查',
      status: '已领取',
      claimed_by: claimedBy?.trim() || caseItem.receiver,
      claimed_at: now(),
      checked_at: '',
      result: '',
      source: '原取证单',
      delivered_at: '',
      deliveries: 0,
      last_error: '',
    }
    store.inspections.push(inspection)
    log(caseItem, `领取${slot}核查`, `从原取证单领取 ${inspection.inspection_no}`)
    return { ok: true, message: `已从原取证单领取${slot}核查 ${inspection.inspection_no}`, inspection_no: inspection.inspection_no }
  })
}

// 补传实查结果：同一份结果多次补传只算一次，不新生任务。
export function deliverInspectionResult(
  caseNo: string,
  input: { result?: string; delivered_at?: string } = {},
): EvidenceResult {
  return mutate(caseNo, (caseItem, store) => {
    const inspection = inspectionsFor(store, caseNo, '叶背').find((item) => item.kind === '现场巡查')
    if (!inspection) {
      return { ok: false, message: '没有叶背现场核查，不能凭空补传结果' }
    }
    if (!inspection.result && !input.result?.trim()) {
      return { ok: false, message: '还没有实查结果可补传，留待补' }
    }
    if (input.result?.trim()) inspection.result = input.result.trim()
    if (inspection.status !== '已补传') {
      inspection.status = '已补传'
      inspection.delivered_at = input.delivered_at?.trim() || now()
      inspection.deliveries += 1
      inspection.last_error = ''
    }
    caseItem.slots['叶背'].inspection_no = inspection.inspection_no
    caseItem.slots['叶背'].inspection_delivered_at = inspection.delivered_at
    if (caseItem.patrol_status === '已实查待补传') caseItem.patrol_status = '已补传'
    log(caseItem, '叶背实查结果补传', `${inspection.inspection_no} 补传（第 ${inspection.deliveries} 次），只保留一份结果`)
    return { ok: true, message: `叶背实查结果已补传（${inspection.inspection_no}），只产生一份叶背追查结果`, inspection_no: inspection.inspection_no }
  })
}

export function setRootTaken(caseNo: string, input: CaptureInput = {}): EvidenceResult {
  const photo = input.photo ?? simulatedPhoto(`${caseNo}-根颈-补拍`)
  return mutate(caseNo, (caseItem, store) => {
    const evidence = caseItem.slots['根颈'] ?? emptySlot('根颈')
    evidence.receipt = 'local'
    evidence.source = '现场补拍'
    evidence.photo_name = photo.name
    evidence.photo_data = photo.data
    evidence.reporter = input.reporter?.trim() || caseItem.observer
    evidence.captured_at = input.captured_at?.trim() || now()
    evidence.diagnosis = input.diagnosis?.trim() || '根颈补拍照片'
    evidence.updated_at = now()
    caseItem.slots['根颈'] = evidence
    if (caseItem.permission !== 'granted') {
      caseItem.failure_reason = '相机权限仍被拒绝，根颈照片只留在本机，留待恢复后续传'
      return { ok: false, persist: true, message: '相机权限仍被拒绝，根颈照片已在本机留存待传' }
    }
    deliverSlot(caseItem, '根颈', store)
    return { ok: true, message: '根颈照片已送达' }
  })
}

// ---------- 销项 ----------

export function closeCase(caseNo: string): EvidenceResult {
  return mutate(caseNo, (caseItem) => {
    const problems: string[] = []
    for (const slot of caseItem.required_slots ?? []) {
      const evidence = caseItem.slots[slot]
      if (evidence?.receipt !== 'delivered' || !evidence?.photo_name) {
        problems.push(`${slot}没有实际收到可诊断的照片`)
        continue
      }
      if (!evidence.diagnosis?.trim()) {
        problems.push(`${slot}照片缺少诊断结论`)
      }
    }
    if (caseItem.patrol_status === '已实查待补传') {
      problems.push('现场实查结果尚未补传')
    }
    if (problems.length) {
      caseItem.closed_at = ''
      log(caseItem, '销项被拦下', `仍缺：${problems.join('；')}，留待补`)
      return { ok: false, message: `不能销项：${problems.join('；')}，留待补` }
    }
    caseItem.closed_at = now()
    log(caseItem, '销项', '受害部位证据已实际收到且可诊断')
    return { ok: true, message: '取证单已销项' }
  })
}

// 测试与演示用：接受一份本机照片直接作为送达材料。
export function deliveredPhotoCount(caseNo: string): number {
  const caseItem = findCase(caseNo)
  if (!caseItem) return 0
  return SLOT_NAMES.filter((slot) => caseItem.slots[slot]?.receipt === 'delivered').length
}

export function inspectionCount(caseNo: string, slot?: EvidenceSlotName): number {
  return inspectionsFor(loadEvidence(), caseNo, slot).length
}

export function patrolResolvableForObservation(observationNo: string): boolean {
  const store = loadEvidence()
  return store.cases.some(
    (item) => item.observation_no === observationNo || item.patrol_observation_no === observationNo,
  )
}

export function slotEvidenceLabel(caseNo: string, slot: EvidenceSlotName): string {
  const caseItem = findCase(caseNo)
  return RECEIPT_LABEL[caseItem?.slots[slot]?.receipt ?? 'missing']
}
