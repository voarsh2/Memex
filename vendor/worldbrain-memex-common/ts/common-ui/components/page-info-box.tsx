import React from 'react'
import styled, { css } from 'styled-components'
import { normalizeUrl } from '../../url-utils/normalize'
import { User } from '../../web-interface/types/users'
import { SharedPageInfo } from '../../content-sharing/types'
import ItemBox from '../components/item-box'
import CreationInfo, { CreationInfoProps } from './creation-info'
import { isMemexPageAPdf } from '../../page-indexing/utils'
import Icon from '../components/icon'
import { ViewportBreakpoint } from '../styles/types'
import { extractIdFromUrl } from '../../utils/youtube-url'

const OpenIcon = styled(Icon)`
    display: none;
` as any // TODO: fix typing here

const Spacer = styled.div`
    flex: 1;
    height: fill-available;
`

const PageContentBox = styled.div<{
    viewportBreakpoint: ViewportBreakpoint
    isEpisode?: boolean
}>`
    display: flex;
    flex-direction: column;
    padding: 15px 20px 10px 20px;
    grid-gap: 6px;
    border-radius: 10px 10px 0 0;
    flex: 1;
    width: 100%;
    height: 100%;

    ${(props) =>
        (props.viewportBreakpoint === 'small' ||
            props.viewportBreakpoint === 'mobile') &&
        css``}
`

const PageContentBoxBottom = styled.div`
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    border-top: 1px solid ${(props) => props.theme.colors.greyScale3};
    min-height: 40px;
    height: fit-content;
    padding: 5px 15px 5px 20px;
`

const PageInfoBoxLink = styled.div<{
    viewportBreakpoint: string
    disableHover: boolean
}>`
    text-decoration: none;
    cursor: pointer;
    display: flex;
    height: 100%;

    border-radius: 12px 12px 0 0;

    &:hover {
        background: ${(props) =>
            !props.disableHover && props.theme.colors.greyScale3};
        cursor: ${(props) => (!props.disableHover ? 'pointer' : 'default')};
        //outline: 2px solid ${(props) => props.theme.colors.greyScale3};
    }
`

const YoutubeInfoBoxLink = styled.div<{
    viewportBreakpoint: string
    disableHover: boolean
}>`
    text-decoration: none;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    min-height: 140px;
    height: fit-content;

    border-radius: 12px 12px 0 0;

    &:hover {
        background: ${(props) =>
            !props.disableHover && props.theme.colors.greyScale3};
        cursor: ${(props) => (!props.disableHover ? 'pointer' : 'default')};
        //outline: 2px solid ${(props) => props.theme.colors.greyScale3};
    }

    ${(props) =>
        props.viewportBreakpoint === 'mobile' &&
        css`
            flex-direction: column;
            align-items: center;
        `}
`

const SpotifyInfoBoxLink = styled.div<{
    isEpisode: boolean
    viewportBreakpoint: string
    disableHover: boolean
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
        background: ${(props) =>
            !props.disableHover && props.theme.colors.greyScale3};
        cursor: ${(props) => (!props.disableHover ? 'pointer' : 'default')};
        //outline: 2px solid ${(props) => props.theme.colors.greyScale3};
    }

    ${(props) =>
        props.viewportBreakpoint === 'mobile' &&
        css`
            flex-direction: column;
            align-items: center;
        `}
`

const PageInfoBoxRight = styled.div`
    text-decoration: none;
    cursor: default;
`

const PageInfoBoxActions = styled.div`
    display: flex;
    position: relative;
`
const PageInfoBoxAction = styled.div<{ image?: string }>`
    display: block;
    cursor: pointer;
    ${(props) =>
        props.image &&
        css`
            background-image: url('${props.image}');
            background-size: contain;
            background-position: center center;
            background-repeat: no-repeat;
        `}
`

const StyledPageResult = styled.div`
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    height: 100%;

    ${(props) =>
        props.theme.variant === 'light' &&
        css`
            box-shadow: ${props.theme.borderStyles
                .boxShadowHoverElementsLighter};
            border: 1px solid ${props.theme.colors.greyScale2};
        `};
`

const ResultContent = styled.a`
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
    color: ${(props) => props.theme.colors.white};
    overflow-x: hidden;
    text-overflow: ellipsis;
    line-height: 21px;
    overflow-wrap: anywhere;
`

const PageTitleContainer = styled.div`
    margin-bottom: 8px;
    display: flex;
    flex-direction: row;
`

const TweetTitleContainer = styled.div`
    margin-bottom: 8px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    grid-gap: 5px;
`

const SpotifyTitleContainer = styled.div`
    margin-bottom: 8px;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    grid-gap: 5px;
`

const VideoFrameWrapper = styled.div<{
    viewportBreakpoint: ViewportBreakpoint
}>`
    height: 140px;
    border-radius: 0 10px 0 0;
    position: relative;
    width: 35%;

    ${(props) =>
        props.viewportBreakpoint === 'mobile' &&
        css`
            width: 90%;
            margin-bottom: 10px;
            justify-content: center;
            border-radius: 12px;
            height: 170px;
        `}
`

const SpotifyFrameWrapper = styled.div<{
    isEpisode: boolean
    viewportBreakpoint: ViewportBreakpoint
}>`
    height: ${(props) => (props.isEpisode ? '152px' : '80px')};
    display: flex;
    align-items: center;
    border-radius: 12px;
    position: relative;
    width: 35%;
    margin-top: ${(props) => (props.isEpisode ? '0' : '15px')};

    ${(props) =>
        props.viewportBreakpoint === 'mobile' &&
        css`
            width: 90%;
            margin-bottom: 10px;
        `}
`

const Spotifyiframe = styled.iframe`
    border: none;
    border-radius: 12px;
    width: auto;
    width: 100%;
    height: 100%;
`

const IframeBox = styled.iframe<{
    viewportBreakpoint: ViewportBreakpoint
}>`
    border: none;
    border-radius: 0 12px 0 0;
    width: auto;
    width: 100%;
    height: 100%;

    ${(props) =>
        props.viewportBreakpoint === 'mobile' &&
        css`
            border-radius: 12px;
        `}
`

const PageTitle = styled(Margin)`
    font-size: 16px;
    font-weight: 500;
    color: ${(props) => props.theme.colors.greyScale5};
    justify-content: flex-start;
    align-items: center;
    line-height: 24px;
`
const TweetTitle = styled(Margin)`
    font-size: 16px;
    font-weight: 400;
    color: ${(props) => props.theme.colors.greyScale5};
    justify-content: flex-start;
    align-items: center;
    line-height: 24px;
    font-style: italic;
`

const PDFIcon = styled.div<{ variant: string }>`
    background: ${(props) =>
        props.variant === 'dark-mode'
            ? props.theme.colors.greyScale5
            : props.theme.colors.prime1};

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

const CreatorBox = styled.div``

export type PageInfoBoxAction =
    | {
          image: string
          onClick?: () => void
          count?: number
      }
    | { node: React.ReactNode }

export interface PageInfoBoxProps {
    pageInfo: Pick<
        SharedPageInfo,
        | 'fullTitle'
        | 'createdWhen'
        | 'updatedWhen'
        | 'originalUrl'
        | 'normalizedUrl'
    >
    type: 'page' | 'pdf'
    creator?: CreationInfoProps['creatorInfo'] | null
    actions?: Array<PageInfoBoxAction>
    children?: React.ReactNode
    onClick?: React.MouseEventHandler
    renderCreationInfo?: (props: CreationInfoProps) => React.ReactNode
    variant?: 'new-item' | 'dark-mode'
    viewportBreakpoint?: ViewportBreakpoint
}

export default function PageInfoBox(props: PageInfoBoxProps) {
    const { pageInfo } = props
    const [domain] = pageInfo.normalizedUrl.split('/')
    const renderCreationInfo =
        props.renderCreationInfo ?? ((props) => <CreationInfo {...props} />)
    const hasTitle = pageInfo.fullTitle && pageInfo.fullTitle.length > 0
    const normalizedOriginalUrl = normalizeUrl(pageInfo.originalUrl)
    const isLocalPdf = isMemexPageAPdf({ url: pageInfo.originalUrl })
    const isYoutubeVideo = pageInfo.originalUrl.startsWith(
        'https://www.youtube.com/watch',
    )
    const isSpotify = pageInfo.originalUrl.startsWith(
        'https://open.spotify.com',
    )

    if (domain === 'twitter.com') {
        const author = hasTitle && pageInfo.fullTitle?.split('on Twitter: "')[0]
        const tweet = hasTitle
            ? pageInfo.fullTitle.includes('on Twitter: ')
                ? pageInfo.fullTitle
                      ?.split('on Twitter: "')[1]
                      .split('/ Twitter')[0]
                : pageInfo.fullTitle.split('/ Twitter')[0]
            : normalizedOriginalUrl
        const finalTweet = tweet ? tweet.slice(0, tweet.length - 2) : ''

        return (
            <ItemBox variant={props.variant}>
                <StyledPageResult>
                    <PageInfoBoxLink
                        onClick={
                            props.actions?.length > 0 &&
                            props.actions[0]['node'].props.onClick
                        }
                        disableHover={
                            props.actions && props.actions.length === 0
                        }
                        viewportBreakpoint={props.viewportBreakpoint}
                    >
                        <PageContentBox
                            viewportBreakpoint={props.viewportBreakpoint}
                        >
                            <TweetTitleContainer>
                                <Author>{author}</Author>
                                <TweetTitle>
                                    {hasTitle
                                        ? `"${finalTweet}"`
                                        : normalizedOriginalUrl}
                                </TweetTitle>
                            </TweetTitleContainer>
                            {!isLocalPdf && (
                                <ResultContent
                                    href={pageInfo.originalUrl}
                                    target="_blank"
                                    onClick={(event) => {
                                        props.onClick
                                        event.stopPropagation()
                                    }}
                                >
                                    <Icon
                                        icon={'twitterLogo'}
                                        heightAndWidth={'16px'}
                                        hoverOff
                                        color="prime1"
                                    />
                                    <PageUrl>
                                        {props.type === 'pdf'
                                            ? normalizedOriginalUrl
                                            : domain}
                                    </PageUrl>
                                    <OpenIcon
                                        icon={'goTo'}
                                        color={'greyScale3'}
                                        heightAndWidth={'16px'}
                                    />
                                </ResultContent>
                            )}
                            {isLocalPdf && (
                                <PageUrl>
                                    Locally stored PDF. Request it from the
                                    curator.
                                </PageUrl>
                            )}
                        </PageContentBox>
                    </PageInfoBoxLink>
                    <PageContentBoxBottom>
                        <CreatorBox>
                            {props.creator &&
                                renderCreationInfo({
                                    creatorInfo: props.creator,
                                    createdWhen:
                                        pageInfo.updatedWhen ??
                                        pageInfo.createdWhen,
                                    viewportBreakpoint:
                                        props.viewportBreakpoint,
                                })}
                        </CreatorBox>
                        {props.actions && (
                            <PageInfoBoxRight>
                                <PageInfoBoxActions>
                                    {props.actions.map((action, actionIndex) =>
                                        'image' in action ? (
                                            <PageInfoBoxAction
                                                key={actionIndex}
                                                onClick={action.onClick}
                                            >
                                                <Icon
                                                    icon={action.image}
                                                    heightAndWidth="16px"
                                                />
                                            </PageInfoBoxAction>
                                        ) : (
                                            <React.Fragment key={actionIndex}>
                                                {action.node}
                                            </React.Fragment>
                                        ),
                                    )}
                                </PageInfoBoxActions>
                            </PageInfoBoxRight>
                        )}
                    </PageContentBoxBottom>
                </StyledPageResult>
            </ItemBox>
        )
    }

    if (isYoutubeVideo) {
        const title = hasTitle && pageInfo.fullTitle?.split('- YouTube')[0]
        const url = pageInfo.originalUrl

        const buildYoutubeEmbedd = () => {
            const videoID = extractIdFromUrl(url)
            const embedLink = 'https://www.youtube.com/embed/' + videoID

            return embedLink
        }

        return (
            <ItemBox variant={props.variant}>
                <StyledPageResult>
                    <YoutubeInfoBoxLink
                        onClick={
                            props.actions?.length > 0 &&
                            props.actions[0]['node'].props.onClick
                        }
                        viewportBreakpoint={props.viewportBreakpoint}
                        disableHover={
                            props.actions && props.actions.length === 0
                        }
                    >
                        <PageContentBox
                            viewportBreakpoint={props.viewportBreakpoint}
                        >
                            <TweetTitleContainer>
                                <PageTitle>
                                    {hasTitle ? title : normalizedOriginalUrl}
                                </PageTitle>
                            </TweetTitleContainer>
                            <ResultContent
                                href={pageInfo.originalUrl}
                                target="_blank"
                                onClick={(event) => {
                                    props.onClick
                                    event.stopPropagation()
                                }}
                            >
                                <Icon
                                    icon={'youtubeLogo'}
                                    heightAndWidth={'16px'}
                                    hoverOff
                                    originalImage
                                />
                                <PageUrl>
                                    {props.type === 'pdf'
                                        ? normalizedOriginalUrl
                                        : domain}
                                </PageUrl>
                                <OpenIcon
                                    icon={'goTo'}
                                    color={'greyScale3'}
                                    heightAndWidth={'16px'}
                                />
                            </ResultContent>
                        </PageContentBox>
                        <VideoFrameWrapper
                            viewportBreakpoint={props.viewportBreakpoint}
                        >
                            <IframeBox
                                viewportBreakpoint={props.viewportBreakpoint}
                                src={buildYoutubeEmbedd()}
                                allowFullScreen
                            />
                        </VideoFrameWrapper>
                    </YoutubeInfoBoxLink>
                    <PageContentBoxBottom>
                        <CreatorBox>
                            {props.creator &&
                                renderCreationInfo({
                                    creatorInfo: props.creator,
                                    createdWhen:
                                        pageInfo.updatedWhen ??
                                        pageInfo.createdWhen,
                                    viewportBreakpoint:
                                        props.viewportBreakpoint,
                                })}
                        </CreatorBox>
                        {props.actions && (
                            <PageInfoBoxRight>
                                <PageInfoBoxActions>
                                    {props.actions.map((action, actionIndex) =>
                                        'image' in action ? (
                                            <PageInfoBoxAction
                                                key={actionIndex}
                                                onClick={action.onClick}
                                            >
                                                <Icon
                                                    icon={action.image}
                                                    heightAndWidth="16px"
                                                />
                                            </PageInfoBoxAction>
                                        ) : (
                                            <React.Fragment key={actionIndex}>
                                                {action.node}
                                            </React.Fragment>
                                        ),
                                    )}
                                </PageInfoBoxActions>
                            </PageInfoBoxRight>
                        )}
                    </PageContentBoxBottom>
                </StyledPageResult>
            </ItemBox>
        )
    }

    if (isSpotify) {
        const spotifyID = pageInfo.originalUrl.split(
            'https://open.spotify.com/',
        )[1]
        const url = pageInfo.originalUrl
        const domainSpotify = domain.split('open.')[1]

        const buildSpotifyEmbedd = () => {
            const embedLink =
                'https://open.spotify.com/embed/' + spotifyID + '?theme=0'
            return embedLink
        }

        const isEpisode = spotifyID.startsWith('episode')

        let title = hasTitle && pageInfo.fullTitle

        if (isEpisode) {
            title =
                hasTitle &&
                pageInfo.fullTitle?.split(' | Podcast on Spotify')[0]
        } else {
            title = hasTitle && pageInfo.fullTitle?.split('Spotify – ')[1]
        }

        return (
            <ItemBox variant={props.variant}>
                <StyledPageResult>
                    <SpotifyInfoBoxLink
                        onClick={
                            props.actions?.length > 0 &&
                            props.actions[0]['node'].props.onClick
                        }
                        isEpisode={isEpisode}
                        viewportBreakpoint={props.viewportBreakpoint}
                        disableHover={
                            props.actions && props.actions.length === 0
                        }
                    >
                        <PageContentBox
                            viewportBreakpoint={props.viewportBreakpoint}
                            isEpisode={isEpisode}
                        >
                            <SpotifyTitleContainer>
                                <PageTitle>
                                    {hasTitle ? title : normalizedOriginalUrl}
                                </PageTitle>
                            </SpotifyTitleContainer>
                            <ResultContent
                                href={pageInfo.originalUrl}
                                target="_blank"
                                onClick={(event) => {
                                    props.onClick
                                    event.stopPropagation()
                                }}
                            >
                                <Icon
                                    icon={'spotifyLogo'}
                                    heightAndWidth={'16px'}
                                    hoverOff
                                    originalImage
                                />
                                <PageUrl>
                                    {props.type === 'pdf'
                                        ? normalizedOriginalUrl
                                        : domainSpotify}
                                </PageUrl>
                                <OpenIcon
                                    icon={'goTo'}
                                    color={'greyScale3'}
                                    heightAndWidth={'16px'}
                                />
                            </ResultContent>
                            <Spacer />
                        </PageContentBox>
                        <SpotifyFrameWrapper
                            isEpisode={isEpisode}
                            viewportBreakpoint={props.viewportBreakpoint}
                        >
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
                    <PageContentBoxBottom>
                        <CreatorBox>
                            {props.creator &&
                                renderCreationInfo({
                                    creatorInfo: props.creator,
                                    createdWhen:
                                        pageInfo.updatedWhen ??
                                        pageInfo.createdWhen,
                                    viewportBreakpoint:
                                        props.viewportBreakpoint,
                                })}
                        </CreatorBox>
                        {props.actions && (
                            <PageInfoBoxRight>
                                <PageInfoBoxActions>
                                    {props.actions.map((action, actionIndex) =>
                                        'image' in action ? (
                                            <PageInfoBoxAction
                                                key={actionIndex}
                                                onClick={action.onClick}
                                            >
                                                <Icon
                                                    icon={action.image}
                                                    heightAndWidth="16px"
                                                />
                                            </PageInfoBoxAction>
                                        ) : (
                                            <React.Fragment key={actionIndex}>
                                                {action.node}
                                            </React.Fragment>
                                        ),
                                    )}
                                </PageInfoBoxActions>
                            </PageInfoBoxRight>
                        )}
                    </PageContentBoxBottom>
                </StyledPageResult>
            </ItemBox>
        )
    }

    return (
        <ItemBox variant={props.variant}>
            <StyledPageResult>
                <PageInfoBoxLink
                    onClick={
                        props.actions?.length > 0 &&
                        props.actions[0]['node'].props.onClick
                    }
                    disableHover={props.actions && props.actions.length === 0}
                    viewportBreakpoint={props.viewportBreakpoint}
                >
                    <PageContentBox
                        viewportBreakpoint={props.viewportBreakpoint}
                    >
                        <PageTitleContainer>
                            {props.type === 'pdf' && (
                                <PDFIcon variant={props.variant} />
                            )}
                            <PageTitle>
                                {hasTitle
                                    ? pageInfo.fullTitle
                                    : normalizedOriginalUrl}
                            </PageTitle>
                        </PageTitleContainer>
                        {!isLocalPdf && (
                            <ResultContent
                                href={pageInfo.originalUrl}
                                target="_blank"
                                onClick={(event) => {
                                    props.onClick
                                    event.stopPropagation()
                                }}
                            >
                                <PageUrl>
                                    {props.type === 'pdf'
                                        ? normalizedOriginalUrl
                                        : domain}
                                </PageUrl>
                                <OpenIcon
                                    icon={'goTo'}
                                    color={'greyScale3'}
                                    heightAndWidth={'16px'}
                                />
                            </ResultContent>
                        )}
                        {isLocalPdf && (
                            <PageUrl>
                                Locally stored PDF. Request it from the curator.
                            </PageUrl>
                        )}
                    </PageContentBox>
                </PageInfoBoxLink>
                <PageContentBoxBottom>
                    <CreatorBox>
                        {props.creator &&
                            renderCreationInfo({
                                creatorInfo: props.creator,
                                createdWhen:
                                    pageInfo.updatedWhen ??
                                    pageInfo.createdWhen,
                                viewportBreakpoint: props.viewportBreakpoint,
                            })}
                    </CreatorBox>
                    {props.actions && (
                        <PageInfoBoxRight>
                            <PageInfoBoxActions>
                                {props.actions.map((action, actionIndex) =>
                                    'image' in action ? (
                                        <PageInfoBoxAction
                                            key={actionIndex}
                                            onClick={action.onClick}
                                        >
                                            <Icon
                                                icon={action.image}
                                                heightAndWidth="16px"
                                            />
                                        </PageInfoBoxAction>
                                    ) : (
                                        <React.Fragment key={actionIndex}>
                                            {action.node}
                                        </React.Fragment>
                                    ),
                                )}
                            </PageInfoBoxActions>
                        </PageInfoBoxRight>
                    )}
                </PageContentBoxBottom>
            </StyledPageResult>
        </ItemBox>
    )
}
