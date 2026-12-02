// 相机/相册照片的本地处理：照片只留在本机，读取成 data URL 便于离线留存与重试。

export type PhotoPayload = {
  name: string
  data: string
}

const MAX_FILE_BYTES = 2 * 1024 * 1024

function svgDataUrl(lines: string[], background: string): string {
  const text = lines
    .map((line, index) => `<text x="24" y="${48 + index * 28}" font-size="18" fill="#173c32">${line}</text>`)
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240" viewBox="0 0 420 240">
  <rect width="420" height="240" rx="16" fill="${background}"/>
  <rect x="12" y="12" width="396" height="216" rx="12" fill="none" stroke="#708c70" stroke-width="2"/>
  <ellipse cx="340" cy="190" rx="54" ry="28" fill="#dce9cc" stroke="#708c70"/>
  <circle cx="326" cy="184" r="4" fill="#ab6e29"/>
  <circle cx="344" cy="192" r="4" fill="#ab6e29"/>
  <circle cx="356" cy="183" r="4" fill="#ab6e29"/>
  ${text}
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// 示例照片用于没有真实文件的演示/测试环境，仍是可见的实际图片而不是空占位。
export function simulatedPhoto(label: string): PhotoPayload {
  return {
    name: `${label.replace(/[\\/:*?"<>|\s]+/g, '-')}.svg`,
    data: svgDataUrl([`P15 现场照片`, label, `本机留存 · 可离线补传`], '#eef3ea'),
  }
}

export function fileToPhoto(file: File): Promise<PhotoPayload> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('照片超过 2MB，请压缩后再补拍'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('照片读取失败，请重新选择'))
    reader.onload = () => {
      const data = typeof reader.result === 'string' ? reader.result : ''
      if (!data) {
        reject(new Error('照片内容为空，请重新选择'))
        return
      }
      resolve({ name: file.name || '现场照片.jpg', data })
    }
    reader.readAsDataURL(file)
  })
}

export async function photoFromInput(event: Event): Promise<PhotoPayload | null> {
  const input = event.target as HTMLInputElement | null
  const file = input?.files?.[0]
  if (!file) return null
  return fileToPhoto(file)
}
