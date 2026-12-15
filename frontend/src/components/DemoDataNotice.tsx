import { Alert } from '@heroui/react'

/**
 * Reminds the user that the current screen is still fed by scaffolding data.
 * Removed page by page as Phase 2+ ships real backend responses.
 */
export function DemoDataNotice({ what }: { what: string }) {
  return (
    <Alert status="warning">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>Dữ liệu minh hoạ (Phase 1)</Alert.Title>
        <Alert.Description>
          {what} đang dùng dữ liệu mẫu để hoàn thiện giao diện. Phase 2–5 sẽ thay bằng kết quả thật
          từ backend; frontend không bao giờ tự tính hash hay chữ ký.
        </Alert.Description>
      </Alert.Content>
    </Alert>
  )
}
