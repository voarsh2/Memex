import type { JSX } from 'react'
import React, { useEffect, useState, useRef } from 'react'
import type { YoutubeService } from '../../services/youtube'
import type { YoutubePlayerOptions } from '../../services/youtube/types'
import styled, { css } from 'styled-components'
import { isMemexPageAPdf } from '../../page-indexing/utils'
import Icon from '../components/icon'
import { ViewportBreakpoint } from '../styles/types'
import { TooltipBox } from './tooltip-box'
import LoadingIndicator from './loading-indicator'
import { convertMemexURLintoTelegramURL } from '../../telegram/utils'
import TextArea from './text-area'
import { extractIdFromUrl } from '../../utils/youtube-url'

export type PageInfoBoxAction =
    | {
          image: string
          onClick?: () => void
          count?: number
      }
    | { node: React.ReactNode }

export interface BlockContentProps {
    type: 'page' | 'annotation' | 'rss-feed-item' | 'pdf' | 'markdown'
    normalizedUrl: string
    originalUrl: string
    onEditTitleChange?: (changedTitle: string) => void
    onEditTitleSave?: (changedTitle: string) => void
    fullTitle?: string | undefined
    pdfUrl?: string
    onClick?: React.MouseEventHandler
    favIcon?: string
    viewportBreakpoint?: ViewportBreakpoint
    mainContentHover?: string
    youtubeService?: YoutubeService
    youtubePlayerEvents?: YoutubePlayerOptions['events']
    youtubeProgressLabel?: React.ReactNode
    memexIcon?: string
    entryData?: any
    getRootElement: () => HTMLElement
    editTitleState?: string
    renderCreationInfo?: () => JSX.Element
    renderSpacePicker?: () => JSX.Element
    inPageMode?: boolean
    showVideoFullScreen?: boolean
    contextLocation?: 'in-page' | 'webUI' | 'dashboard'
}

export function getBlockContentYoutubePlayerId(normalizedPageUrl: string) {
    return `block_content_youtube_player_${normalizedPageUrl}`
}

// Keep the iframe outside React's child reconciliation: YouTube replaces its
// placeholder, so the placeholder cannot itself be a React-owned DOM node.
export function EmbeddedYoutubePlayer({ service, playerId, videoId, events }: {
    service: YoutubeService
    playerId: string
    videoId: string
    events?: YoutubePlayerOptions['events']
}) {
    const host = useRef<HTMLDivElement>(null)
    const handlers = useRef(events)
    handlers.current = events
    useEffect(() => {
        const placeholder = document.createElement('div')
        placeholder.id = playerId
        host.current!.appendChild(placeholder)
        void service.createYoutubePlayer(playerId, {
            width: 'fill-available', height: 'fill-available', videoId,
            events: {
                onReady: event => handlers.current?.onReady?.(event),
                onStateChange: event => handlers.current?.onStateChange?.(event),
            },
        }).catch(console.error)
        return () => {
            service.unregisterYoutubePlayer(playerId)
            host.current?.replaceChildren()
        }
    }, [service, playerId, videoId])
    return <YoutubeIframe ref={host} />
}

export default function BlockContent(props: BlockContentProps) {
    const [domain] = props.normalizedUrl?.split('/') || ''
    const hasTitle = props.fullTitle && props.fullTitle.length > 0

    const normalizedOriginalUrl = props.normalizedUrl
    const isLocalPdf =
        props.originalUrl?.startsWith('blob:') ||
        props.originalUrl?.startsWith('file://') ||
        props.pdfUrl?.includes('memex.cloud')

    const isYoutubeVideo =
        props.originalUrl?.startsWith('https://www.youtube.com/watch') ||
        props.originalUrl?.startsWith('https://youtu.be/')
    const isSpotify = props.originalUrl?.startsWith('https://open.spotify.com')
    const isOtherVideo =
        props.originalUrl?.startsWith('https://vimeo.com/') ||
        props.originalUrl?.startsWith('https://odysee.com/') ||
        props.originalUrl?.startsWith('https://www.bitchute.com/') ||
        props.originalUrl?.startsWith('https://crowdbunker.com/') ||
        props.originalUrl?.startsWith('https://www.dailymotion.com/') ||
        props.originalUrl?.includes('dailymotion.com/')

    const isTelegram = props.originalUrl?.startsWith(
        'https://web.telegram.org/',
    )

    const [changedTitle, setChangedTitle] = useState(
        props.fullTitle ?? props.normalizedUrl,
    )

    const [isTitleEditing, setIsTitleEditing] = useState(
        props.editTitleState != null,
    )

    useEffect(() => {
        setIsTitleEditing(props.editTitleState != null)
        // setChangedTitle(
        //     props.editTitleState != null
        //         ? props.editTitleState
        //         : props.fullTitle ?? props.normalizedUrl,
        // )
    }, [props.editTitleState])

    const [truncatedTextState, setTruncatedTextState] = useState(false)

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.stopPropagation()
            e.preventDefault()
            props.onEditTitleSave(changedTitle)
        }
        if (e.key === 'Escape') {
            e.stopPropagation()
            props.onEditTitleChange(null)
        }
        e.stopPropagation()
    }

    if (domain === 'twitter.com' || domain === 'x.com') {
        const detectSeparatorString =
            domain === 'x.com' ? /(\s\w+\b\s(x:))/ : /(\s\w+\b\s(Twitter:))/

        const isTwitterProfile =
            props.fullTitle?.match(detectSeparatorString)?.length ?? undefined

        let author
        let tweet
        let finalTweet = ''
        let userHandle

        if (!hasTitle) {
            author = domain
            finalTweet = normalizedOriginalUrl
        }

        if (isTwitterProfile == null) {
            let authorName

            if (props.fullTitle?.includes(' / X')) {
                authorName =
                    props.fullTitle?.split('/ X')[0] ?? props.normalizedUrl
            }
            if (props.fullTitle?.includes(' / Twitter')) {
                authorName =
                    props.fullTitle?.split('/ Twitter')[0] ??
                    props.normalizedUrl
            }

            author = domain
            userHandle = props.normalizedUrl?.split('/')[1]
            finalTweet = authorName ?? props.fullTitle
        } else {
            userHandle = props.normalizedUrl?.split('/')[1]
            author =
                props.fullTitle?.split(detectSeparatorString)[0] +
                ' (@' +
                userHandle +
                ')'

            if (props.fullTitle?.includes(' / X')) {
                tweet = props.fullTitle
                    ?.split(detectSeparatorString)[3]
                    .split('/ X')[0]
            }
            if (props.fullTitle?.includes(' / Twitter')) {
                tweet = props.fullTitle
                    ?.split(detectSeparatorString)[3]
                    .split('/ Twitter')[0]
            }

            finalTweet = tweet
                ? tweet?.slice(2, tweet.length - 2)
                : (props.fullTitle ?? props.normalizedUrl)
        }

        // const author =
        //     hasTitle && props.fullTitle?.split(detectSeparatorString)[0]
        // const tweet = hasTitle
        //     ? isTwitterProfile != null
        //         ? props.fullTitle
        //               ?.split(detectSeparatorString)[3]
        //               .split('/ Twitter')[0]
        //         : props.fullTitle.split('/ Twitter')[0]
        //     : normalizedOriginalUrl

        // const finalTweet =
        //     isTwitterProfile != null ? tweet.slice(2, tweet.length - 2) : ''

        const AuthorLink =
            domain === 'x.com'
                ? 'https://x.com/' + props.normalizedUrl.split('/')[1]
                : 'https://twitter.com/' + props.normalizedUrl.split('/')[1]

        return (
            <PageInfoBoxLink
                href={!isTitleEditing ? props.originalUrl : null}
                target={'_blank'}
            >
                <PageContentBox>
                    <TweetTitleContainer>
                        {isTitleEditing ? (
                            <TitleEditBox>
                                <TextArea
                                    value={changedTitle}
                                    onChange={(e) => {
                                        setChangedTitle(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                        props.onEditTitleChange(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                    }}
                                    onKeyDown={handleKeyDown}
                                    minHeight="22px"
                                    autoFocus
                                />
                            </TitleEditBox>
                        ) : (
                            <TweetText showFullTweet={truncatedTextState}>
                                {hasTitle
                                    ? `${finalTweet}`
                                    : normalizedOriginalUrl}
                                {finalTweet && finalTweet?.length > 300 && (
                                    <TweetTextMoreButton
                                        showFullTweet={truncatedTextState}
                                        onClick={(event) => {
                                            event.stopPropagation()
                                            event.preventDefault()
                                            if (truncatedTextState) {
                                                setTruncatedTextState(false)
                                            } else {
                                                setTruncatedTextState(true)
                                            }
                                        }}
                                    >
                                        <Icon
                                            icon={
                                                truncatedTextState
                                                    ? 'expand'
                                                    : 'compress'
                                            }
                                            heightAndWidth="16px"
                                            hoverOff
                                        />
                                        {truncatedTextState
                                            ? 'Show Full Tweet'
                                            : 'Hide Tweet'}
                                    </TweetTextMoreButton>
                                )}
                            </TweetText>
                        )}
                        <TwitterAuthorBox>
                            <Icon
                                icon={'twitter'}
                                heightAndWidth={'18px'}
                                hoverOff
                                color="twitter"
                            />
                            <TweetDomain
                                onClick={(event) => {
                                    event.stopPropagation()
                                    event.preventDefault()
                                    window.open(AuthorLink, '_blank')
                                }}
                            >
                                {author}
                                {props.renderCreationInfo &&
                                    props.renderCreationInfo()}
                                {props.renderSpacePicker &&
                                    props.renderSpacePicker()}
                            </TweetDomain>
                        </TwitterAuthorBox>
                    </TweetTitleContainer>
                </PageContentBox>
            </PageInfoBoxLink>
        )
    }
    if (isTelegram) {
        const url = props.originalUrl

        const URLclean = new URL(url)
        const userName = URLclean.hash
        const author = userName.replace('#', '')

        const AuthorLink = props.originalUrl

        return (
            <PageInfoBoxLink
                href={!isTitleEditing ? props.originalUrl : null}
                target={'_blank'}
            >
                <PageContentBox>
                    <TweetTitleContainer>
                        <TwitterAuthorBox>
                            <Icon
                                icon={'telegram'}
                                heightAndWidth={'22px'}
                                hoverOff
                                color="twitter"
                                originalImage
                            />
                            <TweetDomain
                                onClick={(event) => {
                                    event.stopPropagation()
                                    event.preventDefault()
                                    window.open(AuthorLink, '_blank')
                                }}
                            >
                                {author}
                                {props.renderCreationInfo &&
                                    props.renderCreationInfo()}
                                {props.renderSpacePicker &&
                                    props.renderSpacePicker()}
                            </TweetDomain>
                        </TwitterAuthorBox>
                        {isTitleEditing ? (
                            <TitleEditBox>
                                <TextArea
                                    value={changedTitle}
                                    onChange={(e) => {
                                        setChangedTitle(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                        props.onEditTitleChange(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                    }}
                                    onKeyDown={handleKeyDown}
                                    minHeight="22px"
                                    autoFocus
                                />
                            </TitleEditBox>
                        ) : (
                            <TweetText showFullTweet={truncatedTextState}>
                                {hasTitle
                                    ? `${props.fullTitle}`
                                    : convertMemexURLintoTelegramURL(
                                          normalizedOriginalUrl,
                                      )}
                            </TweetText>
                        )}
                    </TweetTitleContainer>
                </PageContentBox>
            </PageInfoBoxLink>
        )
    }

    if (isYoutubeVideo) {
        const { youtubeService } = props
        const title = hasTitle && props.fullTitle?.split('- YouTube')[0]
        const url = props.originalUrl

        const videoId = extractIdFromUrl(url)

        const playerId = getBlockContentYoutubePlayerId(props.normalizedUrl)
        return (
            <YoutubeInfoBoxLink
                viewportBreakPoint={props.viewportBreakpoint}
                href={!isTitleEditing ? props.originalUrl : null}
                target={'_blank'}
                videoSizeFull={props.showVideoFullScreen}
                inPageMode={props.inPageMode}
                contextLocation={props.contextLocation}
            >
                <PageContentBox videoSizeFull={props.showVideoFullScreen}>
                    <TweetTitleContainer>
                        {isTitleEditing ? (
                            <TitleEditBox>
                                <TextArea
                                    value={changedTitle}
                                    onChange={(e) => {
                                        setChangedTitle(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                        props.onEditTitleChange(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                    }}
                                    onKeyDown={handleKeyDown}
                                    minHeight="22px"
                                    autoFocus
                                />
                            </TitleEditBox>
                        ) : (
                            <PageTitle>
                                {hasTitle
                                    ? props.fullTitle
                                    : normalizedOriginalUrl}
                            </PageTitle>
                        )}
                    </TweetTitleContainer>
                    <TwitterAuthorBox>
                        <Icon
                            icon={'youtubeLogo'}
                            heightAndWidth={'20px'}
                            hoverOff
                            originalImage
                        />
                        <PageUrl>Youtube.com</PageUrl>
                        {props.renderCreationInfo && props.renderCreationInfo()}
                        {props.renderSpacePicker && props.renderSpacePicker()}
                    </TwitterAuthorBox>
                </PageContentBox>
                {(props.contextLocation === 'webUI' ||
                    props.contextLocation === 'dashboard') && (
                    <>
                        <VideoFrameWrapper
                            viewportBreakPoint={props.viewportBreakpoint}
                            videoSizeFull={props.showVideoFullScreen}
                            contextLocation={props.contextLocation}
                        >
                            {props.youtubeProgressLabel}
                            {!props.youtubeService && (
                                <LoadingIndicator size={20} />

                                // <IframeBox
                                //     className={'videoFrame'}
                                //     src={buildYoutubeEmbedd()}
                                //     allowFullScreen
                                //     id={playerId}
                                // />
                            )}
                            {props.youtubeService && (
                                <EmbeddedYoutubePlayer
                                    service={youtubeService!}
                                    playerId={playerId}
                                    videoId={videoId}
                                    events={props.youtubePlayerEvents}
                                />
                            )}
                        </VideoFrameWrapper>
                    </>
                )}
            </YoutubeInfoBoxLink>
        )
    }

    if (isOtherVideo) {
        let embedURL = props.originalUrl?.split('?')[0]

        if (props.originalUrl?.startsWith('https://vimeo.com/')) {
            const videoID = props.originalUrl
                ?.split('https://vimeo.com/')[1]
                .split('/')[0]
            embedURL = 'https://player.vimeo.com/video/' + videoID
        } else if (props.originalUrl?.startsWith('https://odysee.com/')) {
            const videoID = props.originalUrl?.split('https://odysee.com/')[1]
            // Handle Odysee embedding (Placeholder: Actual embed format might differ)
            embedURL = 'https://odysee.com/$/embed/' + videoID
        } else if (props.originalUrl?.startsWith('https://www.bitchute.com/')) {
            const videoID = props.originalUrl?.split(
                'https://www.bitchute.com/video/',
            )[1]
            embedURL = 'https://www.bitchute.com/embed/' + videoID
        } else if (props.originalUrl?.startsWith('https://rumble.com/')) {
            const videoID = props.originalUrl
                ?.split('https://rumble.com/')[1]
                .split('-')[0]
            embedURL = 'https://rumble.com/embed/' + videoID
        } else if (props.originalUrl?.startsWith('https://crowdbunker.com/')) {
            const videoID = props.originalUrl?.split(
                'https://crowdbunker.com/v/',
            )[1]
            // Handle Crowd Bunker embedding (assuming this service uses a similar pattern, you'd need to adjust)
            embedURL = 'https://crowdbunker.com/embed/' + videoID
        } else if (
            props.originalUrl?.startsWith('https://www.dailymotion.com/') ||
            props.originalUrl?.includes('dailymotion.com/')
        ) {
            const videoID = props.originalUrl?.split(
                'https://www.dailymotion.com/video/',
            )[1]
            embedURL = 'https://www.dailymotion.com/embed/video/' + videoID
        } else {
            // Handle other cases or throw an error
            console.error('Unsupported video URL')
        }

        // Now you have your embedURL ready for whichever domain the original URL was for.

        return (
            <YoutubeInfoBoxLink
                viewportBreakPoint={props.viewportBreakpoint}
                href={!isTitleEditing ? props.originalUrl : null}
                target={'_blank'}
                videoSizeFull={props.showVideoFullScreen}
            >
                <PageContentBox videoSizeFull={props.showVideoFullScreen}>
                    <TwitterAuthorBox>
                        {props.favIcon && (
                            <FavIconBox>
                                <FavIconImg src={props.favIcon} />
                            </FavIconBox>
                        )}
                        <PageUrl>{domain}</PageUrl>
                        {props.renderCreationInfo && props.renderCreationInfo()}
                        {props.renderSpacePicker && props.renderSpacePicker()}
                    </TwitterAuthorBox>
                    <TweetTitleContainer>
                        {isTitleEditing ? (
                            <TitleEditBox>
                                <TextArea
                                    value={changedTitle}
                                    onChange={(e) => {
                                        setChangedTitle(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                        props.onEditTitleChange(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                    }}
                                    onKeyDown={handleKeyDown}
                                    minHeight="22px"
                                    autoFocus
                                />
                            </TitleEditBox>
                        ) : (
                            <PageTitle>
                                {hasTitle
                                    ? props.fullTitle
                                    : normalizedOriginalUrl}
                            </PageTitle>
                        )}
                    </TweetTitleContainer>
                </PageContentBox>
                <VideoFrameWrapper
                    viewportBreakPoint={props.viewportBreakpoint}
                    videoSizeFull={props.showVideoFullScreen}
                    contextLocation={props.contextLocation}
                >
                    <IframeBox
                        className={'videoFrame'}
                        allow="autoplay; fullscreen; picture-in-picture"
                        src={embedURL}
                        allowFullScreen
                    />
                </VideoFrameWrapper>
            </YoutubeInfoBoxLink>
        )
    }

    if (isSpotify) {
        const spotifyID = props.originalUrl?.split(
            'https://open.spotify.com/',
        )[1]
        const url = props.originalUrl
        const domainSpotify = domain.split('open.')[1]

        const buildSpotifyEmbedd = () => {
            const embedLink =
                'https://open.spotify.com/embed/' + spotifyID + '?theme=0'
            return embedLink
        }

        const isEpisode = spotifyID.startsWith('episode')

        let title = hasTitle && props.fullTitle

        if (isEpisode) {
            title =
                hasTitle && props.fullTitle?.split(' | Podcast on Spotify')[0]
        } else {
            title = hasTitle && props.fullTitle?.split('Spotify – ')[1]
        }

        return (
            <SpotifyInfoBoxLink
                href={!isTitleEditing ? props.originalUrl : null}
                isEpisode={isEpisode}
                target={'_blank'}
            >
                <PageContentBox isEpisode={isEpisode}>
                    <ResultContent
                    // href={props.originalUrl}
                    // target="_blank"
                    // onClick={(event) => {
                    //     props.onClick
                    //     event.stopPropagation()
                    // }}
                    >
                        <Icon
                            icon={'spotifyLogo'}
                            heightAndWidth={'18px'}
                            hoverOff
                            originalImage
                        />
                        <PageUrl>{domainSpotify}</PageUrl>
                        {props.renderCreationInfo && props.renderCreationInfo()}
                        {props.renderSpacePicker && props.renderSpacePicker()}
                    </ResultContent>
                    <SpotifyTitleContainer>
                        {isTitleEditing ? (
                            <TitleEditBox>
                                <TextArea
                                    value={changedTitle}
                                    onChange={(e) => {
                                        setChangedTitle(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                        props.onEditTitleChange(
                                            (e.target as HTMLTextAreaElement)
                                                .value,
                                        )
                                    }}
                                    onKeyDown={handleKeyDown}
                                    minHeight="22px"
                                    autoFocus
                                />
                            </TitleEditBox>
                        ) : (
                            <PageTitle>
                                {hasTitle
                                    ? props.fullTitle
                                    : normalizedOriginalUrl}
                            </PageTitle>
                        )}
                    </SpotifyTitleContainer>
                </PageContentBox>
                <SpotifyFrameWrapper isEpisode={isEpisode}>
                    <Spotifyiframe
                        frameBorder="0"
                        allow="autoplay"
                        clipboard-write
                        width="100%"
                        encrypted-media
                        picture-in-picture
                        src={buildSpotifyEmbedd()}
                    />
                </SpotifyFrameWrapper>
            </SpotifyInfoBoxLink>
        )
    }

    if (props.type === 'pdf') {
        let pdfDomain
        let pdfNormalizedUrl
        if (props.pdfUrl?.startsWith('http')) {
            pdfDomain = props.pdfUrl
                ? props.pdfUrl?.split('://')[1]?.split('/')[0]
                : undefined

            pdfNormalizedUrl = props.pdfUrl
                ? props.pdfUrl?.split('://')[1]
                : undefined
        } else {
            pdfDomain = props.pdfUrl?.substring(
                0,
                props.pdfUrl?.lastIndexOf('/'),
            )
            pdfNormalizedUrl = props.pdfUrl?.substring(
                0,
                props.pdfUrl.lastIndexOf('/'),
            )
        }

        return (
            <PageInfoBoxLink
                // href={!isTitleEditing ? props.pdfUrl : null}
                target={'_blank'}
                onClick={!isTitleEditing ? props.onClick : null}
            >
                <PageContentBox>
                    {isTitleEditing ? (
                        <TitleEditBox>
                            <TextArea
                                value={changedTitle}
                                onChange={(e) => {
                                    setChangedTitle(
                                        (e.target as HTMLTextAreaElement).value,
                                    )
                                    props.onEditTitleChange(
                                        (e.target as HTMLTextAreaElement).value,
                                    )
                                }}
                                onKeyDown={handleKeyDown}
                                minHeight="22px"
                                autoFocus
                            />
                        </TitleEditBox>
                    ) : (
                        <PageTitle>
                            {hasTitle ? props.fullTitle : pdfNormalizedUrl}
                        </PageTitle>
                    )}
                    <PageTitleContainer>
                        <DomainBox>
                            <Icon
                                filePath="filePDF"
                                heightAndWidth="22px"
                                padding={'2px 0px 2px 0px'}
                                hoverOff
                            />
                            <PageUrl>
                                {isLocalPdf ? 'PDF File' : pdfDomain}
                                {/* {props.type === 'pdf'
                            ? normalizedOriginalUrl */}
                            </PageUrl>
                        </DomainBox>
                        {props.renderCreationInfo && props.renderCreationInfo()}
                        {props.renderSpacePicker && props.renderSpacePicker()}
                    </PageTitleContainer>
                    {/* <ResultContent
                        href={props.originalUrl}
                        target="_blank"
                        onClick={(event) => {
                            props.onClick
                            event.stopPropagation()
                        }}
                    >

                        <OpenIcon
                            icon={'goTo'}
                            color={'greyScale3'}
                            heightAndWidth={'16px'}
                        />
                    </ResultContent> */}
                    {/* {isLocalPdf && (
                        <PageUrl
                        >
                            Locally stored PDF. Request it from the curator.
                        </PageUrl>

                    )} */}
                </PageContentBox>
            </PageInfoBoxLink>
        )
    }
    if (props.type === 'markdown') {
        const urlToFile = props.originalUrl
        return (
            <PageInfoBoxLink
                href={!isTitleEditing ? urlToFile : null}
                target={'_blank'}
            >
                <PageContentBox>
                    <SourceApplicationIconBox>
                        <Icon
                            filePath={props.favIcon}
                            heightAndWidth="18px"
                            padding={'2px 0px 2px 0px'}
                            hoverOff
                            originalImage
                        />
                    </SourceApplicationIconBox>
                    <PageTitleContainer>
                        <PageTitle>{props.entryData?.pageTitle}</PageTitle>
                    </PageTitleContainer>
                </PageContentBox>
            </PageInfoBoxLink>
        )
    }

    return (
        <PageInfoBoxLink
            href={!isTitleEditing ? props.originalUrl : null}
            target={'_blank'}
        >
            <PageContentBox>
                {isTitleEditing ? (
                    <TitleEditBox>
                        <TextArea
                            value={changedTitle}
                            onChange={(e) => {
                                setChangedTitle(
                                    (e.target as HTMLTextAreaElement).value,
                                )
                                props.onEditTitleChange(
                                    (e.target as HTMLTextAreaElement).value,
                                )
                            }}
                            onKeyDown={handleKeyDown}
                            minHeight="22px"
                            autoFocus
                        />
                    </TitleEditBox>
                ) : (
                    <PageTitle>
                        {hasTitle ? props.fullTitle : normalizedOriginalUrl}
                    </PageTitle>
                )}
                <PageTitleContainer>
                    <DomainBox>
                        {props.favIcon && (
                            <FavIconBox>
                                <FavIconImg
                                    src={
                                        props.originalUrl?.includes(
                                            'memex.social',
                                        ) ||
                                        (props.originalUrl?.includes(
                                            'memex.garden',
                                        ) &&
                                            props.memexIcon != null)
                                            ? props.memexIcon
                                            : props.favIcon
                                    }
                                />
                            </FavIconBox>
                        )}
                        <PageUrl>{domain}</PageUrl>
                    </DomainBox>
                    {props.renderCreationInfo && props.renderCreationInfo()}
                    {props.renderSpacePicker && props.renderSpacePicker()}
                </PageTitleContainer>
                {/* <ResultContent
                        href={props.originalUrl}
                        target="_blank"
                        onClick={(event) => {
                            props.onClick
                            event.stopPropagation()
                        }}
                    >

                        <OpenIcon
                            icon={'goTo'}
                            color={'greyScale3'}
                            heightAndWidth={'16px'}
                        />
                    </ResultContent> */}
                {/* {isLocalPdf && (
                        <PageUrl
                        >
                            Locally stored PDF. Request it from the curator.
                        </PageUrl>

                    )} */}
            </PageContentBox>
        </PageInfoBoxLink>
    )
}

const DomainBox = styled.div`
    display: flex;
    align-items: center;
    grid-gap: 5px;
`

const TitleEditBox = styled.div`
    margin-top: 15px;
    width: fill-available;
    width: -moz-available;
`

const PageTitleEdit = styled.div`
    position: absolute;
    right: 2px;
    top: 2px;
    display: none;
    align-items: center;
    justify-content: center;
`

const SourceApplicationIconBox = styled.div`
    position: absolute;
    top: 5px;
    right: 5px;
`

const TweetTextMoreButton = styled.div<{
    showFullTweet: boolean
}>`
    width: 99%;
    height: 30px;
    backdrop-filter: blur(8px);
    background-color: ${(props) => props.theme.colors.greyScale1}20;
    position: absolute;
    bottom: 0px;
    color: ${(props) => props.theme.colors.greyScale5};
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    border-radius: 8px;
    display: flex;
    justify-content: center;
    align-items: center;
    font-size: 12px;

    ${(props) =>
        props.showFullTweet &&
        css`
            margin-top: 10px;
            position: relative;
        `};

    &:hover {
        background-color: ${(props) => props.theme.colors.greyScale2}70;
    }
`

const EventPill = styled.div`
    background-color: ${(props) => props.theme.colors.greyScale4};
    color: ${(props) => props.theme.colors.greyScale6};
    font-size: 12px;
    padding: 3px 4px;
    border-radius: 3px;
    margin-left: 5px;
`

const ActionButtonContainer = styled.div`
    display: flex;
    align-items: center;
    z-index: 22;
    position: absolute;
    top: 10px;
    right: 10px;
    grid-gap: 5px;
`

const pdfImage = null

const OpenIcon = styled(Icon)`
    display: none;
` as any // TODO: fix typing here

const PageContentBox = styled.div<{
    isEpisode?: boolean
    videoSizeFull?: boolean
}>`
    display: flex;
    flex-direction: column;
    padding: 15px 20px 15px 20px;
    grid-gap: 5px;
    border-radius: 10px 10px 0 0;
    flex: 1;
    width: fill-available;
    height: 100%;
    position: relative;

    ${(props) =>
        props.videoSizeFull &&
        css`
            padding: 0px 20px 15px 20px;
        `};
`

const PageInfoBoxLink = styled.a`
    text-decoration: none;
    cursor: pointer;
    display: flex;
    height: 100%;
    position: relative;

    border-radius: 12px 12px 0 0;
    text-decoration: none;

    &:hover {
        text-decoration: none !important;
    }

    &::before,
    &::after {
        content: unset !important;
    }
`

const YoutubeInfoBoxLink = styled.a<{
    viewportBreakPoint: ViewportBreakpoint
    videoSizeFull: boolean
    inPageMode?: boolean
    contextLocation?: BlockContentProps['contextLocation']
}>`
    text-decoration: none;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    /* min-height: 150px; */
    height: fit-content;
    border-radius: 6px;
    position: relative;

    ${(props) =>
        props.videoSizeFull &&
        css`
            flex-direction: column-reverse;
        `};

    ${(props) =>
        props.viewportBreakPoint === 'mobile' &&
        css`
            flex-direction: column;
            grid-gap: 15px;
        `}

    ${(props) =>
        props.contextLocation === 'webUI' &&
        props.viewportBreakPoint === 'mobile' &&
        css`
            width: 100%;
            min-width: 0;
            gap: 10px;
        `}

    &:hover {
        text-decoration: none !important;
    }

    ${(props) =>
        props.inPageMode &&
        css`
            min-height: unset;
        `}

    &::before,
    &::after {
        content: unset !important;
    }
`

const SpotifyInfoBoxLink = styled.a<{
    isEpisode: boolean
}>`
    text-decoration: none;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    flex-direction: row;
    align-items: flex-start;
    min-height: ${(props) => props.isEpisode && '152px'};
    height: 100%;
    border-radius: 12px 12px 0 0;

    &:hover {
        text-decoration: none !important;
    }

    &::before,
    &::after {
        content: unset !important;
    }
`
const ResultContent = styled.div`
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    text-overflow: ellipsis;
    min-height: 24px;
    height: fit-content;
    overflow: hidden;
    width: fit-content;
    grid-gap: 5px;
    text-decoration: none;
    color: ${(props) => props.theme.colors.white};

    &:hover ${OpenIcon} {
        display: flex;
    }
`
const PageUrl = styled.span`
    font-size: 14px;
    font-weight: 400;
    color: ${(props) => props.theme.colors.greyScale5};
    display: flex;
    height: 20px;
    align-items: center;
    user-select: none;
    margin-right: 5px;
    white-space: nowrap;
`
const TweetDomain = styled.span`
    font-size: 14px;
    font-weight: 400;
    color: ${(props) => props.theme.colors.greyScale5};
    display: flex;
    height: 20px;
    align-items: center;
    user-select: none;
    grid-gap: 10px;
    white-space: nowrap;
`

// Replace styled(Margin) with styled.div + margin-bottom
const PageTitleContainer = styled.div`
    margin-bottom: 8px;
    display: flex;
    flex-direction: row;
    align-items: center;
    grid-gap: 10px;
    justify-content: flex-start;
    width: fit-content;
`

const TweetTitleContainer = styled.div`
    margin-bottom: 8px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    grid-gap: 10px;
    width: 'fill-available';
    width: -moz-available;
`

const SpotifyTitleContainer = styled.div`
    margin-bottom: 8px;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    grid-gap: 5px;
`

const ReSizeButton = styled.div`
    display: flex;
    z-index: 22;
    top: 0px;
`

const VideoFrameWrapper = styled.div<{
    viewportBreakPoint: ViewportBreakpoint
    videoSizeFull: boolean
    contextLocation?: BlockContentProps['contextLocation']
}>`
    border-radius: 5px;
    position: relative;
    margin: 10px 10px 10px 30px;
    width: 40%;
    min-height: 150px;
    display: block;

    ${(props) =>
        props.viewportBreakPoint === 'mobile' &&
        css`
            height: 180px;
            width: fill-available;
            margin: 10px 10px 10px 10px;
        `}
    ${(props) =>
        props.contextLocation === 'webUI' &&
        props.viewportBreakPoint === 'mobile' &&
        !props.videoSizeFull &&
        css`
            box-sizing: border-box;
            width: 100%;
            height: auto;
            min-height: 0;
            aspect-ratio: 16 / 9;
            margin: 0;
            overflow: hidden;

            & > div {
                width: 100%;
                height: 100%;
                min-height: 0;
            }

            & iframe {
                display: block;
                width: 100%;
                height: 100%;
                /* The embedded player supplies a desktop inline minimum. */
                min-height: 0 !important;
            }
        `}
    ${(props) =>
        props.videoSizeFull &&
        css`
            padding-bottom: 56.25%;
            width: fill-available;
            height: 0px;
            margin: 0 0 15px 0;
            min-height: unset;
            border-radius: 8px 8px 0 0;

            & iframe {
                position: absolute;
                top: 0px;
                width: 100%;
                height: 100%;
                border-radius: 11px 11px 0 0;
            }
        `};
`

const SpotifyFrameWrapper = styled.div<{
    isEpisode: boolean
}>`
    height: ${(props) => (props.isEpisode ? '152px' : '80px')};
    display: flex;
    align-items: center;
    border-radius: 6px;
    position: relative;
    width: 35%;
    padding: 15px;
    /* margin-top: ${(props) => (props.isEpisode ? '0' : '15px')}; */
`

const Spotifyiframe = styled.iframe`
    border: none;
    border-radius: 6px;
    width: auto;
    width: 100%;
    height: 100%;
`

const IframeBox = styled.iframe<{}>`
    border: none;
    border-radius: 8px;
    width: auto;
    width: 100%;
    height: 100%;
    position: absolute;
    top: 0px;
    left: 0px;
`
const YoutubeIframe = styled.div<{}>`
    border-radius: 8px;
    min-height: 150px;
    width: fill-available;
`

// Replace styled(Margin) with styled.div + margin-bottom
const PageTitle = styled.div`
    margin-bottom: 8px;
    font-size: 16px;
    font-weight: 500;
    color: ${(props) => props.theme.colors.white};
    justify-content: flex-start;
    align-items: flex-start;
    display: flex;
    grid-gap: 10px;
    word-break: break-word;
    line-height: 28px;
    position: relative;

    &:hover ${PageTitleEdit} {
        display: flex;
    }
`

const TweetText = styled.div<{
    // was styled(Margin)
    showFullTweet: boolean
}>`
    margin-bottom: 8px;
    font-size: 16px;
    font-weight: 400;
    color: ${(props) => props.theme.colors.white};
    justify-content: flex-start;
    word-break: break-word;
    line-height: 24px;
    white-space: pre-wrap;
    position: relative;
    height: fit-content;
    overflow: hidden;
    position: relative;

    ${(props) =>
        props.showFullTweet &&
        css`
            max-height: 150px;
        `};

    &:hover ${PageTitleEdit} {
        display: flex;
    }
`

const TweetTitle = styled.div`
    // was styled(Margin)
    margin-bottom: 8px;
    font-size: 16px;
    font-weight: 400;
    color: ${(props) => props.theme.colors.greyScale5};
    justify-content: flex-start;
    align-items: center;
    line-height: 24px;
    font-style: italic;
`

const PDFIcon = styled.div`
    mask-image: url(${pdfImage});
    height: 19px;
    width: 16px;
    mask-position: center center;
    mask-size: contain;
    display: flex;
    margin-right: 5px;
    mask-repeat: no-repeat;
`

const Author = styled.div`
    font-size: 12px;
    color: ${(props) => props.theme.colors.white};
`

const TwitterAuthorBox = styled.div`
    display: flex;
    align-items: center;
    grid-gap: 5px;
    user-select: none;
    white-space: nowrap;
`

const FavIconBox = styled.div`
    width: 18px;
    height: 18px;
    margin-right: 5px;
    margin-top: 4px;
`
const FavIconImg = styled.img`
    height: 100%;
    border-radius: 2px;
`
