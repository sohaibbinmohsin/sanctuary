import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react'

const knownVideoSrcs = new Set<string>()

function looksLikeVideoSrc(src: string): boolean {
  return /\.(mp4|webm|mov|m4v)(?:$|[?#])/i.test(src)
}

export type ProofMediaProps = {
  src: string
  alt: string
  className?: string
  style?: CSSProperties
  controls?: boolean
  retrySrc?: string | null
  onClick?: (e: MouseEvent<HTMLImageElement | HTMLVideoElement>) => void
}

export function ProofMedia({
  src,
  alt,
  className,
  style,
  controls = false,
  retrySrc,
  onClick,
}: ProofMediaProps) {
  const [displaySrc, setDisplaySrc] = useState(src)
  const [retried, setRetried] = useState(false)
  const [asVideo, setAsVideo] = useState(() => knownVideoSrcs.has(src) || looksLikeVideoSrc(src))

  useEffect(() => {
    setDisplaySrc(src)
    setRetried(false)
    setAsVideo(knownVideoSrcs.has(src) || looksLikeVideoSrc(src))
  }, [src])

  if (asVideo) {
    return (
      <video
        src={src}
        aria-label={alt}
        className={className}
        style={style}
        controls={controls}
        muted={!controls}
        playsInline
        preload="metadata"
        onClick={onClick}
      />
    )
  }

  return (
    <img
      src={displaySrc}
      alt={alt}
      className={className}
      style={style}
      onClick={onClick}
      onError={() => {
        if (!retried) {
          setRetried(true)
          if (retrySrc && retrySrc !== displaySrc) {
            setDisplaySrc(retrySrc)
            return
          }
          const sep = displaySrc.includes('?') ? '&' : '?'
          setDisplaySrc(`${displaySrc}${sep}t=${Date.now()}`)
          return
        }
        knownVideoSrcs.add(src)
        setAsVideo(true)
      }}
    />
  )
}
