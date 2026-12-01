import { Alert, Button, Card, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'
import { ApiError } from '../api'
import { useAuth } from '../auth'

export default function LoginPage() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username.trim(), password)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <Card withBorder radius="md" w="100%" maw={380} padding="lg">
        <form onSubmit={submit} data-testid="login-form">
          <Stack>
            <div>
              <Title order={2}>Warehouse sign in</Title>
              <Text size="sm" c="dimmed">Use the account issued to you by an administrator.</Text>
            </div>
            {error && <Alert color="red" role="alert" data-testid="login-error">{error}</Alert>}
            <TextInput label="Username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required data-autofocus />
            <PasswordInput label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            <Button type="submit" loading={busy}>Sign in</Button>
          </Stack>
        </form>
      </Card>
    </div>
  )
}
