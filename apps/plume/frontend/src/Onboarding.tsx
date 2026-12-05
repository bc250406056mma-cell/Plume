import { useEffect, useRef, useState } from 'react'
import { ArrowRight, MessageSquare, Wand2, FolderOpen } from 'lucide-react'
import './Onboarding.css'

interface OnboardingProps {
  user: string
  onDone: (displayName: string) => void
}

type Step = 'name' | 'welcome' | 'intro' | 'done'

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

export default function Onboarding({ user, onDone }: OnboardingProps) {
  const [step, setStep] = useState<Step>('name')
  const [nameValue, setNameValue] = useState(user || '')
  const [displayLines, setDisplayLines] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement | null>(null)
  const runRef = useRef(0)
  const nameRef = useRef(nameValue)
  nameRef.current = nameValue

  useEffect(() => {
    if (step === 'name') inputRef.current?.focus()
  }, [step])

  const cleanName = () => nameValue.trim()

  const runSequence = async (runId: number, displayName: string) => {
    setDisplayLines([])
    await wait(250)
    if (runId !== runRef.current) return

    setStep('welcome')
    const welcome = [
      `Welcome${displayName ? `, ${displayName}` : ''}!`,
      'Let me introduce myself…'
    ]
    for (const line of welcome) {
      if (runId !== runRef.current) return
      setDisplayLines(prev => [...prev, line])
      await wait(650)
    }
    if (runId !== runRef.current) return
    await wait(600)
    if (runId !== runRef.current) return

    setStep('intro')
    setDisplayLines([])
    await wait(150)
    const intro = [
      `Hi${displayName ? `, ${displayName}` : ''} — welcome to Plume.`,
      'I’m your coding copilot: plan features, write and review code, run agents, and remember context.',
      'Ask me anything below — or press Ctrl+L for a new chat.'
    ]
    for (const line of intro) {
      if (runId !== runRef.current) return
      setDisplayLines(prev => [...prev, line])
      await wait(800)
    }
    if (runId !== runRef.current) return
    await wait(700)
    if (runId !== runRef.current) return

    setStep('done')
    await wait(550)
    if (runId !== runRef.current) return
    onDone(displayName || user || 'User')
  }

  useEffect(() => {
    runRef.current += 1
    return () => { runRef.current += 1 }
  }, [])

  const submitName = (e?: React.FormEvent) => {
    e?.preventDefault()
    const displayName = cleanName()
    if (!displayName) return
    setNameValue(displayName)
    runRef.current += 1
    const runId = runRef.current
    setDisplayLines([])
    void runSequence(runId, displayName)
  }

  return (
    <div className="onb-overlay" role="dialog" aria-modal="true" aria-label="Welcome onboarding">
      <div className="onb-shell">
        {step === 'name' && (
          <form className="onb-stage onb-fade" onSubmit={submitName}>
            <div className="onb-chat-thread">
              <div className="onb-bubble onb-bubble-user">Hello</div>
              <div className="onb-bubble onb-bubble-assistant">
                <div>
                  <p className="onb-type-line">Before we start — what should I call you?</p>
                </div>
              </div>
            </div>
            <div className="onb-name-box">
              <input
                ref={inputRef}
                id="onb-name"
                name="onb-name"
                type="text"
                className="onb-name-input"
                placeholder="Your name"
                value={nameValue}
                onChange={e => setNameValue(e.target.value)}
                autoComplete="name"
                maxLength={48}
              />
              <button type="submit" className="onb-name-go" disabled={!nameValue.trim()} aria-label="Continue">
                <ArrowRight size={16} />
              </button>
            </div>
            <p className="onb-hint">Press Enter to continue</p>
          </form>
        )}

        {step === 'welcome' && (
          <div className="onb-stage onb-fade">
            <div className="onb-welcome-orb" aria-hidden="true" />
            <div className="onb-lines">
              {displayLines.map((line, i) => (
                <p key={`w-${i}`} className="onb-line onb-line-in">{line}</p>
              ))}
            </div>
          </div>
        )}

        {step === 'intro' && (
          <div className="onb-stage onb-fade">
            <div className="onb-chat-thread onb-intro">
              <div className="onb-bubble onb-bubble-assistant">
                <div className="onb-lines">
                  {displayLines.map((line, i) => (
                    <p key={`i-${i}`} className="onb-line onb-line-in">{line}</p>
                  ))}
                </div>
              </div>
            </div>
            <div className="onb-cards">
              <div className="onb-card onb-card-in"><MessageSquare size={14} /><span>Chat with agents</span></div>
              <div className="onb-card onb-card-in"><Wand2 size={14} /><span>Customize tools</span></div>
              <div className="onb-card onb-card-in"><FolderOpen size={14} /><span>Open projects</span></div>
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="onb-stage onb-fade onb-finish">
            <div className="onb-welcome-orb onb-pulse" />
            <p className="onb-finish-text">You’re all set{nameValue.trim() ? `, ${nameValue.trim()}` : ''}.</p>
          </div>
        )}
      </div>
    </div>
  )
}
