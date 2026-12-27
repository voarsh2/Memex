import React, { useEffect, useState } from 'react'
import styled from 'styled-components'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import TextField from '@worldbrain/memex-common/ts/common-ui/components/text-field'
import ErrorBox from '../../common-ui/components/error-box'
import LoadingScreen from '../../common-ui/components/loading-screen'
import DefaultPageLayout from '../../common-ui/layouts/default-page-layout'
import { getViewportBreakpoint } from '../../main-ui/styles/utils'
import type { StorageModules } from '../../storage/types'
import type { Services } from '../../services/types'
import type { Space } from '../../services/server/library'
import type { FollowedSharedList } from '@worldbrain/memex-common/ts/sync-server/follows'

/** Email and password, the only sign-in a server of one's own has here */
function SignIn({ services }: { services: Services }) {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [status, setStatus] = useState('')
    const [busy, setBusy] = useState(false)

    const signIn = async () => {
        if (busy) {
            return
        }
        setBusy(true)
        setStatus('Signing in…')
        try {
            const { result } = await services.auth.loginWithEmailPassword({
                email,
                password,
            })
            setStatus(
                result.status === 'error'
                    ? result.reason === 'wrong-password'
                        ? 'Wrong email or password'
                        : 'Could not sign in'
                    : '',
            )
        } catch {
            setStatus('Could not sign in')
        } finally {
            setBusy(false)
        }
    }
    const signInOnEnter = (event: React.KeyboardEvent) => {
        if (event.key === 'Enter') {
            signIn()
        }
    }

    return (
        <>
            <TextField
                type="email"
                icon="mail"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={signInOnEnter}
            />
            <TextField
                type="password"
                icon="lock"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={signInOnEnter}
            />
            <PrimaryAction
                type="primary"
                size="medium"
                label="Sign in"
                onClick={signIn}
                disabled={busy}
            />
            <p>{status}</p>
        </>
    )
}

interface Props {
    services: Services
    storage: Pick<StorageModules, 'activityStreams'>
    getRootElement: () => HTMLElement
}

/** The signed-in user's spaces, which is where their own library starts */
export default function LibraryPage({
    services,
    storage,
    getRootElement,
}: Props) {
    const { auth, library } = services
    const [ready, setReady] = useState(false)
    const [user, setUser] = useState(() => auth.getCurrentUser())
    const [search, setSearch] = useState('')
    const [spaces, setSpaces] = useState<Space[] | null>(null)
    const [error, setError] = useState<unknown>(null)
    const [followed, setFollowed] = useState<FollowedSharedList[]>([])

    useEffect(() => {
        let mounted = true
        const changed = () => setUser(auth.getCurrentUser())
        auth.events.on('changed', changed)
        auth.waitForAuthReady().then(() => {
            if (mounted) {
                setReady(true)
                setUser(auth.getCurrentUser())
            }
        })
        return () => {
            mounted = false
            auth.events.off('changed', changed)
        }
    }, [])

    const signedIn = ready && !!user
    useEffect(() => {
        if (!signedIn || !library) {
            return
        }
        let mounted = true
        setSpaces(null)
        setFollowed([])
        setError(null)
        Promise.allSettled([library.spaces(), library.followedSpaces()]).then(
            ([ownResult, followedResult]) => {
                if (!mounted) {
                    return
                }
                if (ownResult.status === 'fulfilled') {
                    setSpaces(ownResult.value)
                } else {
                    setError(ownResult.reason)
                }
                if (followedResult.status === 'fulfilled') {
                    setFollowed(followedResult.value)
                }
            },
        )
        return () => {
            mounted = false
        }
    }, [signedIn, library])

    const openSpace = (id: string) =>
        services.router.goTo('collectionDetails', { id })
    const found = (name: string) =>
        name.toLowerCase().includes(search.toLowerCase())
    const layout = (content: React.ReactNode) => (
        <DefaultPageLayout
            services={services}
            storage={storage}
            viewportBreakpoint={getViewportBreakpoint(window.innerWidth)}
            headerTitle="Your library"
            getRootElement={getRootElement}
            children={content}
        />
    )

    if (!ready) {
        return layout(<LoadingScreen />)
    }
    if (!user) {
        return layout(
            <Page>
                <h1>Memex</h1>
                <p>Sign in with your sync account to see your library.</p>
                <SignIn services={services} />
            </Page>,
        )
    }
    return layout(
        <Page>
            <h1>Your spaces</h1>
            <p>Pages are saved with the extension.</p>
            <TextField
                icon="searchIcon"
                placeholder="Find a space"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
            {!spaces &&
                (error ? (
                    <ErrorBox children="Could not load your spaces. Please try again." />
                ) : (
                    <p>Loading your spaces…</p>
                ))}
            {(spaces ?? [])
                .filter((space) => found(space.name))
                .map((space) => (
                    <SpaceRow
                        key={space.id}
                        onClick={() => openSpace(space.id)}
                    >
                        <span>{space.name}</span>
                        <span>{space.pages}</span>
                    </SpaceRow>
                ))}
            {followed.length > 0 && <h2>Spaces you follow</h2>}
            {followed
                .filter((space) => found(space.title))
                .map((space) => (
                    <SpaceRow
                        key={space.id}
                        onClick={() => openSpace(space.id)}
                    >
                        <span>{space.title}</span>
                    </SpaceRow>
                ))}
            <PrimaryAction
                type="secondary"
                size="medium"
                label="Notifications"
                onClick={() => services.router.goTo('homeFeed', {})}
            />
            <PrimaryAction
                type="tertiary"
                size="medium"
                label="Sign out"
                onClick={() => auth.logout()}
            />
        </Page>,
    )
}

const Page = styled.div`
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 700px;
    margin: 0 auto;
    padding: 40px 20px;
    color: ${(props) => props.theme.colors.white};
    font-family: ${(props) => props.theme.fonts.primary};
`

const SpaceRow = styled.button`
    display: flex;
    justify-content: space-between;
    width: 100%;
    padding: 12px 16px;
    border: 0;
    border-radius: 8px;
    cursor: pointer;
    background: ${(props) => props.theme.colors.greyScale1};
    color: inherit;
    font: inherit;
    text-align: left;

    &:hover {
        background: ${(props) => props.theme.colors.greyScale2};
    }
`
