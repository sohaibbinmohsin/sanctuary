import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { ProofMedia } from '@/features/reports/components/ProofMedia'

describe('ProofMedia', () => {
  it('plays mp4 object URLs as video without waiting for an image decode failure', () => {
    render(
      <ProofMedia
        src="https://cdn.example.com/public/reports/draft/clip.mp4"
        alt="Proof video"
        controls
      />,
    )
    const video = screen.getByLabelText('Proof video')
    expect(video.tagName).toBe('VIDEO')
    expect(video).toHaveAttribute('controls')
    expect(video).toHaveAttribute(
      'src',
      'https://cdn.example.com/public/reports/draft/clip.mp4',
    )
  })

  it('keeps jpg URLs on the image path so legacy video-under-jpg can fall back', () => {
    render(
      <ProofMedia
        src="https://cdn.example.com/public/reports/draft/video.jpg"
        alt="Proof photo"
      />,
    )
    const img = screen.getByAltText('Proof photo')
    expect(img.tagName).toBe('IMG')
  })
})
