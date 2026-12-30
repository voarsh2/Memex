import React, { useEffect, useState } from 'react'
import styled from 'styled-components'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'
import LoadingIndicator from '@worldbrain/memex-common/ts/common-ui/components/loading-indicator'
import type { PageVersionsRemoteInterface } from 'src/page-versions/types'
import type { PageUpdate } from './types'

type Watching = Pick<
    PageVersionsRemoteInterface,
    'listUpdates' | 'openPageVersion' | 'setWatch'
>

/**
 * Changes to saved pages, and where there is a web app, its feed of activity in
 * shared spaces beside them
 */
export default function NotificationsView(props: {
    watching: Watching
    /** The web app's feed, if there is one */
    spacesFeed?: React.ReactNode
    onShowSpaces?: () => void
}) {
    const [tab, setTab] = useState<'pages' | 'spaces'>('pages')
    return (
        <Container>
            <Header>
                <Heading>Notifications</Heading>
                {props.spacesFeed && (
                    <Tabs>
                        {(
                            [
                                ['pages', 'Page changes'],
                                ['spaces', 'Shared spaces'],
                            ] as const
                        ).map(([key, label]) => (
                            <PrimaryAction
                                key={key}
                                size="medium"
                                type={tab === key ? 'forth' : 'tertiary'}
                                label={label}
                                onClick={() => {
                                    setTab(key)
                                    if (key === 'spaces') {
                                        props.onShowSpaces?.()
                                    }
                                }}
                            />
                        ))}
                    </Tabs>
                )}
            </Header>
            {tab === 'spaces' ? (
                props.spacesFeed
            ) : (
                <PageUpdates watching={props.watching} />
            )}
        </Container>
    )
}

function PageUpdates({ watching }: { watching: Watching }) {
    const [updates, setUpdates] = useState<PageUpdate[] | null>(null)
    const [failed, setFailed] = useState(false)

    const load = () =>
        watching.listUpdates().then(setUpdates, (err) => {
            console.error('Could not list page changes', err)
            setFailed(true)
        })
    useEffect(() => {
        void load()
    }, [])

    if (failed) {
        return (
            <Empty>
                <p>Could not list the changes.</p>
                <PrimaryAction
                    size="small"
                    type="tertiary"
                    label="Try again"
                    onClick={() => {
                        setFailed(false)
                        void load()
                    }}
                />
            </Empty>
        )
    }
    if (!updates) {
        return (
            <Empty role="status">
                <LoadingIndicator size={24} margin="0 auto 10px" />
                Loading notifications…
            </Empty>
        )
    }
    if (!updates.length) {
        return (
            <Empty>
                No page changes yet. Use Watch on a saved page or a Space to be
                told when it changes.
            </Empty>
        )
    }

    const stop = async (pageUrl: string) => {
        try {
            await watching.setWatch({ target: { pageUrl }, watch: null })
            await load()
        } catch (err) {
            console.error('Could not stop watching', err)
            setFailed(true)
        }
    }
    return (
        <List>
            {updates.map((update) => (
                <Card key={update.ref} alert={update.alert}>
                    <Title href={update.fullUrl} target="_blank">
                        {update.title}
                    </Title>
                    <Summary>{update.summary}</Summary>
                    <Footer>
                        <When>
                            {new Date(update.at).toLocaleDateString()}
                            {update.alert && ' · Watched'}
                        </When>
                        <Actions>
                            {update.watched && (
                                <PrimaryAction
                                    size="small"
                                    type="tertiary"
                                    label="Stop watching"
                                    onClick={() => void stop(update.pageUrl)}
                                />
                            )}
                            <PrimaryAction
                                size="small"
                                type="tertiary"
                                icon="clock"
                                label="View copy"
                                onClick={() => {
                                    void watching
                                        .openPageVersion({
                                            id: update.ref,
                                            url: update.fullUrl,
                                        })
                                        .catch((err) =>
                                            console.error(
                                                'Could not open page copy',
                                                err,
                                            ),
                                        )
                                }}
                            />
                        </Actions>
                    </Footer>
                </Card>
            ))}
        </List>
    )
}

const Container = styled.div`
    display: flex;
    flex-direction: column;
    align-items: center;
    width: fill-available;
    height: 100%;
    overflow-y: auto;
    padding: 60px 20px 20px;
    box-sizing: border-box;
`

const Header = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    max-width: 700px;
    margin-bottom: 20px;
`

const Heading = styled.div`
    font-size: 20px;
    font-weight: 600;
    color: ${(props) => props.theme.colors.white};
`

const Tabs = styled.div`
    display: flex;
    grid-gap: 5px;
`

const List = styled.div`
    display: flex;
    flex-direction: column;
    grid-gap: 10px;
    width: 100%;
    max-width: 700px;
`

const Card = styled.div<{ alert: boolean }>`
    display: flex;
    flex-direction: column;
    grid-gap: 8px;
    padding: 15px 20px;
    border-radius: 10px;
    background: ${(props) => props.theme.colors.greyScale1};
    border: 1px solid ${(props) => props.theme.colors.greyScale2};
    border-left: 3px solid
        ${(props) =>
            props.alert
                ? props.theme.colors.prime1
                : props.theme.colors.greyScale2};
`

const Title = styled.a`
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
    color: ${(props) => props.theme.colors.white};
`

const Summary = styled.div`
    font-size: 14px;
    line-height: 20px;
    color: ${(props) => props.theme.colors.greyScale6};
`

const Footer = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
`

const When = styled.span`
    font-size: 12px;
    color: ${(props) => props.theme.colors.greyScale4};
`

const Actions = styled.div`
    display: flex;
    grid-gap: 5px;
`

const Empty = styled.div`
    max-width: 420px;
    text-align: center;
    font-size: 14px;
    line-height: 20px;
    color: ${(props) => props.theme.colors.greyScale5};

    p {
        margin: 0 0 10px;
    }
`
