import { File } from 'lucide-react'
import { useTheme } from './ThemeContext'
import { getSetiIcon } from './setiIcons'

interface Props {
  name: string
  size?: number
  className?: string
}

export default function SetiIcon({ name, size = 14, className }: Props) {
  const { theme } = useTheme()
  const icon = getSetiIcon(name, theme === 'light')
  if (!icon) return <File size={size} />
  return (
    <span
      className={`seti-icon${className ? ` ${className}` : ''}`}
      style={{
        color: icon.color,
        fontSize: `${Math.round(size * 1.5)}px`,
        width: `${size + 2}px`,
        height: `${size + 2}px`,
      }}
      aria-hidden="true"
    >
      {icon.char}
    </span>
  )
}
