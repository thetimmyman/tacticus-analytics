'use client'

import { Suspense, useState } from 'react'
import { SegmentedToggle } from '@tacticus/ui-kit/SegmentedToggle'
import { LoadingSpinner } from '@tacticus/ui-kit/loading'
import { AccountFrame } from '@/app/components/auth/AccountFrame'
import LoginForm from '@/app/components/auth/LoginForm'
import SimplifiedSignupForm from './signup/SimplifiedSignupForm'

type Mode = 'login' | 'signup'

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>('login')

  return (
    <AccountFrame brandAsTitle>
      <SegmentedToggle<Mode>
        semantics="tab"
        idPrefix="auth-tab"
        label="Authentication mode"
        className="w-full [&>button]:min-h-11 [&>button]:text-sm"
        value={mode}
        onChange={setMode}
        options={[
          {
            value: 'login',
            label: 'Sign In',
            description: 'Show the login form',
            controls: 'auth-login'
          },
          {
            value: 'signup',
            label: 'Create Account',
            description: 'Switch to the create account tab',
            controls: 'auth-signup'
          }
        ]}
      />
      <Suspense fallback={<LoadingSpinner message="Loading account form…" />}>
        <div
          role="tabpanel"
          id="auth-login"
          aria-labelledby="auth-tab-login"
          hidden={mode !== 'login'}
        >
          {mode === 'login' && <LoginForm titleLevel={2} />}
        </div>
        <div
          role="tabpanel"
          id="auth-signup"
          aria-labelledby="auth-tab-signup"
          hidden={mode !== 'signup'}
        >
          {mode === 'signup' && <SimplifiedSignupForm />}
        </div>
      </Suspense>
    </AccountFrame>
  )
}
