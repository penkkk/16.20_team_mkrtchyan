import { useState, type ComponentProps } from 'react'
import { Eye, EyeOff, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type AuthInputProps = ComponentProps<'input'> & { icon: LucideIcon }

export function AuthInput({ className, disabled, icon: Icon, id, type = 'text', ...props }: AuthInputProps) {
  const [passwordVisible, setPasswordVisible] = useState(false)
  const isPassword = type === 'password'
  const visibilityLabel = passwordVisible ? 'Скрыть пароль' : 'Показать пароль'

  return (
    <span className="relative block">
      <Icon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        {...props}
        className={cn(
          'h-11 w-full rounded-md border border-border bg-input px-10 text-base text-foreground outline-none transition',
          'placeholder:text-muted-foreground/70 focus:border-ring focus:ring-3 focus:ring-ring/30',
          'aria-invalid:border-destructive/70 aria-invalid:focus:border-destructive aria-invalid:focus:ring-destructive/20',
          isPassword && 'pr-12 [&::-ms-reveal]:hidden',
          className,
        )}
        disabled={disabled}
        id={id}
        type={isPassword && passwordVisible ? 'text' : type}
      />
      {isPassword && (
        <button
          aria-controls={id}
          aria-label={visibilityLabel}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
          disabled={disabled}
          onClick={() => setPasswordVisible((visible) => !visible)}
          onMouseDown={(event) => event.preventDefault()}
          title={visibilityLabel}
          type="button"
        >
          {passwordVisible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
        </button>
      )}
    </span>
  )
}
