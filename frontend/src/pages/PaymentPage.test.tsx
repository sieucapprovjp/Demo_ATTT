import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { PaymentPage } from './PaymentPage'

describe('PaymentPage', () => {
  it('blocks submission when required fields are empty', async () => {
    const user = userEvent.setup()
    render(<PaymentPage />)

    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(screen.getByText('Nhập tên người gửi')).toBeInTheDocument()
    expect(screen.getByText('Nhập tên người nhận')).toBeInTheDocument()
    expect(screen.getByText('Nhập số tiền')).toBeInTheDocument()
    expect(screen.queryByText(/form hợp lệ/i)).not.toBeInTheDocument()
  })

  it('rejects a non-positive amount', async () => {
    const user = userEvent.setup()
    render(<PaymentPage />)

    await user.type(screen.getByLabelText('Người gửi'), 'Nguyễn An')
    await user.type(screen.getByLabelText('Người nhận'), 'Trần Bình')
    await user.type(screen.getByLabelText(/số tiền/i), '0')
    await user.type(screen.getByLabelText('Mô tả'), 'Học phí')
    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(screen.getByText('Số tiền phải là số dương')).toBeInTheDocument()
  })

  it('accepts a valid payload and shows the preview', async () => {
    const user = userEvent.setup()
    render(<PaymentPage />)

    await user.type(screen.getByLabelText('Người gửi'), 'Nguyễn An')
    await user.type(screen.getByLabelText('Người nhận'), 'Trần Bình')
    await user.type(screen.getByLabelText(/số tiền/i), '250000')
    await user.type(screen.getByLabelText('Mô tả'), 'Học phí lớp ATTT')
    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(screen.getByText(/form hợp lệ/i)).toBeInTheDocument()
    expect(screen.queryByText('Nhập tên người gửi')).not.toBeInTheDocument()
  })

  it('rejects the same sender and receiver', async () => {
    const user = userEvent.setup()
    render(<PaymentPage />)

    await user.type(screen.getByLabelText('Người gửi'), 'Nguyễn An')
    await user.type(screen.getByLabelText('Người nhận'), 'Nguyễn An')
    await user.type(screen.getByLabelText(/số tiền/i), '1000')
    await user.type(screen.getByLabelText('Mô tả'), 'Test')
    await user.click(screen.getByRole('button', { name: /tạo giao dịch/i }))

    expect(screen.getByText('Người nhận phải khác người gửi')).toBeInTheDocument()
  })
})
