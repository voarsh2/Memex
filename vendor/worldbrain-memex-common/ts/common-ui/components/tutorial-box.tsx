import React, { PureComponent, ReactPortal } from 'react'
import styled, { css } from 'styled-components'
import { PrimaryAction } from './PrimaryAction'
import { TooltipBox } from './tooltip-box'
import Icon from './icon'

import ReactDOM from 'react-dom'
import { ClickAway } from './click-away-wrapper'
import LoadingIndicator from './loading-indicator'

export interface Props {
    tutorialId: TutorialIds | string
    getRootElement: (() => HTMLElement) | null
    iconSize?: string
    iconPadding?: string
    onTutorialClose?: () => void
    isHeadless?: boolean
    isSolo?: boolean
}

export interface State {
    tutorialOption: 'video' | 'text' | 'helpChat'
    showTutorialBox: boolean
    minimizedMode: boolean
    tutorialId: string
    iframeLoading: boolean
}

export type TutorialIds =
    | 'memexBasics'
    | 'savePages'
    | 'organiseSpaces'
    | 'annotatePages'
    | 'saveImages'
    | 'askAI'
    | 'sharePages'
    | 'useMobileApp'
    | 'annotatePDFs'
    | 'annotateVideos'
    | 'useTemplates'
    | 'syncWithObsidianLogseq'

export default class TutorialBox extends PureComponent<Props, State> {
    private tooltipButtonRef = React.createRef<HTMLDivElement>()

    componentDidMount() {
        this.setState({
            tutorialId: this.props.tutorialId,
        })
    }

    componentWillUpdate(prevProps: Props): void {
        if (prevProps.tutorialId == null && this.props.tutorialId != null) {
            document.addEventListener('keydown', this.handleArrowKeys)
        }
    }

    componentWillUnmount() {
        document.removeEventListener('keydown', this.handleArrowKeys)
    }

    handleArrowKeys = (event) => {
        if (event.key === 'Escape') {
            this.setState({
                showTutorialBox: false,
            })
            event.preventDefault()
            event.stopPropagation()
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault()
            event.stopPropagation()
            const currentTutorialIndex = Tutorials.findIndex(
                (tutorial) => tutorial.id === this.state.tutorialId,
            )
            if (currentTutorialIndex > 0) {
                const previousTutorialId =
                    Tutorials[currentTutorialIndex - 1].id
                this.setState({ tutorialId: previousTutorialId })
            }
        } else if (event.key === 'ArrowDown') {
            event.preventDefault()
            event.stopPropagation()
            const currentTutorialIndex = Tutorials.findIndex(
                (tutorial) => tutorial.id === this.state.tutorialId,
            )
            if (currentTutorialIndex < Tutorials.length - 1) {
                const nextTutorialId = Tutorials[currentTutorialIndex + 1].id
                this.setState({ tutorialId: nextTutorialId })
            }
        }
    }
    componentDidUpdate(
        prevProps: Readonly<Props>,
        prevState: Readonly<State>,
        snapshot?: any,
    ): void {
        if (prevProps.tutorialId !== this.props.tutorialId) {
            this.setState({
                tutorialId: this.props.tutorialId,
            })
        }
    }

    state: State = {
        tutorialOption: 'video',
        showTutorialBox: false,
        minimizedMode: false,
        tutorialId: 'all',
        iframeLoading: true,
    }

    private renderTutorialBox = () => {
        const selectedTutorial =
            Tutorials.find(
                (tutorial) => tutorial.id === this.state.tutorialId,
            ) ?? Tutorials[0]
        if (!selectedTutorial) {
            return null
        }

        return (
            <TutorialBoxContainer
                onClick={(event) => {
                    event.stopPropagation()
                }}
            >
                {/* <SideBar>
                    {Tutorials.map((tutorial) => (
                        <SidebarTitle
                            onClick={() => {
                                this.setState({
                                    tutorialId: tutorial.id,
                                })
                                if (this.props.isSolo) {
                                    const url = new URL(window.location.href)
                                    url.searchParams.set('id', tutorial.id)
                                    window.history.pushState(
                                        {},
                                        '',
                                        url.toString(),
                                    )
                                }
                            }}
                            selected={tutorial.id === this.state.tutorialId}
                        >
                            <Icon
                                icon={tutorial.icon}
                                heightAndWidth="18px"
                                color="greyScale6"
                                hoverOff
                            />
                            {tutorial.title}
                        </SidebarTitle>
                    ))}
                </SideBar>
                <TutorialBoxContent>
                    <TopBar>
                        <Icon
                            icon={selectedTutorial.icon}
                            heightAndWidth="24px"
                            color="prime1"
                            hoverOff
                        />
                        <TopBarTitleBox>
                            <TutorialTitle>
                                {selectedTutorial.title}
                            </TutorialTitle>
                            <TutorialSubTitle>
                                {selectedTutorial.subTitle}
                            </TutorialSubTitle>
                        </TopBarTitleBox>
                        {!this.props.isSolo && (
                            <TooltipBox
                                tooltipText={'Close'}
                                placement="top"
                                getPortalRoot={this.props.getRootElement}
                            >
                                <Icon
                                    icon="removeX"
                                    heightAndWidth="24px"
                                    onClick={() => {
                                        this.setState({
                                            showTutorialBox: false,
                                        })
                                        this.props.onTutorialClose()
                                    }}
                                />
                            </TooltipBox>
                        )}
                    </TopBar>
                    <SwitcherTop>
                        <PrimaryAction
                            type="menuBar"
                            icon="play"
                            iconSize="16px"
                            size="medium"
                            onClick={() => {
                                this.setState({
                                    tutorialOption: 'video',
                                })
                            }}
                            fullWidth
                            label="Watch"
                            fontColor="greyScale6"
                            backgroundColor={
                                this.state.tutorialOption === 'video' &&
                                'greyScale2'
                            }
                        />
                        <PrimaryAction
                            type="menuBar"
                            icon="highlight"
                            iconSize="16px"
                            size="medium"
                            onClick={() => {
                                this.setState({
                                    iframeLoading: true,
                                    tutorialOption: 'text',
                                })
                            }}
                            fullWidth
                            label="Read"
                            fontColor="greyScale6"
                            backgroundColor={
                                this.state.tutorialOption === 'text' &&
                                'greyScale2'
                            }
                        />
                        <PrimaryAction
                            type="menuBar"
                            icon="chatWithUs"
                            iconSize="16px"
                            size="medium"
                            onClick={() => {
                                this.setState({
                                    tutorialOption: 'helpChat',
                                })
                            }}
                            fullWidth
                            label="Support Chat"
                            fontColor="greyScale6"
                            backgroundColor={
                                this.state.tutorialOption === 'helpChat' &&
                                'greyScale2'
                            }
                        />
                    </SwitcherTop>
                    <TutorialsBox key={selectedTutorial.id}>
                        {this.state.tutorialOption === 'video' ? (
                            <TutorialVideoBox>
                                <TutorialVideo
                                    src={selectedTutorial.videoUrl}
                                    allowFullScreen
                                />
                            </TutorialVideoBox>
                        ) : this.state.tutorialOption === 'helpChat' ? (
                            <ChatFrame src="https://go.crisp.chat/chat/embed/?website_id=05013744-c145-49c2-9c84-bfb682316599" />
                        ) : (*/}
                <TutorialReadContainer>
                    <TutorialContentIframe
                        src={`https://tutorials.memex.garden/${selectedTutorial.id}`}
                        onLoad={() => this.setState({ iframeLoading: false })}
                        iframeLoading={this.state.iframeLoading}
                    />
                    <LoadingIndicator size={40} />
                </TutorialReadContainer>
                {/*)}
                //     </TutorialsBox>
                // </TutorialBoxContent>*/}
            </TutorialBoxContainer>
        )
    }

    private renderTutorialContainer = () => {
        if (this.state.showTutorialBox || this.props.isHeadless) {
            const portalRoot = this.props.getRootElement
            if (!portalRoot) {
                // Handle the case where portalRoot is not available
                console.error('Portal root element is not available')
                return null // Or render something else as a fallback
            }

            return ReactDOM.createPortal(
                <ClickAway
                    onClickAway={() => {
                        this.setState({
                            showTutorialBox: false,
                        })
                        this.props.onTutorialClose()
                    }}
                    blockedBackground
                    centeredElement
                >
                    {this.renderTutorialBox()}
                </ClickAway>,
                portalRoot ? portalRoot() : document.body,
            )
        }
    }

    render() {
        // Ensure that getPortalElement returns a valid DOM element

        if (this.props.isHeadless) {
            return this.renderTutorialContainer()
        }
        if (this.props.isSolo) {
            return this.renderTutorialBox()
        }

        return (
            <TutorialButtonContainer ref={this.tooltipButtonRef}>
                <TooltipBox
                    tooltipText={'Tutorial'}
                    placement="bottom"
                    getPortalRoot={this.props.getRootElement}
                >
                    <Icon
                        icon="helpIcon"
                        heightAndWidth={this.props.iconSize || '20px'}
                        padding={this.props.iconPadding}
                        onClick={(event) => {
                            event.stopPropagation()
                            this.setState({
                                showTutorialBox: !this.state.showTutorialBox,
                            })
                        }}
                    />
                    {this.renderTutorialContainer()}
                </TooltipBox>
            </TutorialButtonContainer>
        )
    }
}

const TutorialBoxContainer = styled.div<{}>`
    display: flex;
    align-items: flex-start;
    justify-content: flex-start;
    height: fit-content;
    height: 600px;
    width: 1000px;
    background: ${(props) => props.theme.colors.greyScale1};
    border-radius: 10px;
    border: 1px solid ${(props) => props.theme.colors.greyScale2};

    transition: width 0.5s ease-in-out;
`
const TutorialBoxContent = styled.div<{}>`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    height: 100%;
    width: fill-available;
`

const TutorialButtonContainer = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
`

const SwitcherTop = styled.div`
    display: flex;
    justify-content: space-between;
    grid-gap: 5px;
    width: 100%;
    padding: revert !important;
    padding: 10px 15px !important;
    width: fill-available;
    > div {
        flex: 1;
    }
`

const TutorialsBox = styled.div`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    width: fill-available;
    padding: revert !important;
    padding: 10px 20px !important;
    height: 100%;
    overflow: scroll;

    &::-webkit-scrollbar {
        display: none;
    }

    scrollbar-width: none;
`

const TutorialTitle = styled.div`
    font-size: 18px;
    font-weight: 800;
    background: ${(props) => props.theme.colors.headerGradient};
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    width: fill-available;
    text-align: left;
    display: flex;
    align-items: center;
    grid-gap: 10px;
`

const TutorialSubTitle = styled.div`
    font-size: 16px;
    font-weight: 500;
    color: ${(props) => props.theme.colors.greyScale5};
    width: fill-available;
    text-align: left;
`

const TutorialVideo = styled.iframe`
    width: 100%; // Take the full width of the container
    height: 100%;
    border: none;
    border-radius: 10px;
`
const TutorialVideoBox = styled.div`
    width: 100%; // Ensure the container takes the full width of its parent
    position: relative; // Positioning context for the absolute positioned iframe
    padding: revert !important;
    padding-top: 56.25% !important;

    iframe {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
    }
`
const TutorialText = styled.div`
    display: flex;
    flex-direction: column;
    font-size: 14px;
    font-weight: 400;
    color: ${(props) => props.theme.colors.greyScale5};
    padding: revert !important;
    margin: revert !important;
    justify-content: flex-start;
    width: 100%;
`
const TutorialTextBlock = styled.div`
    display: inline;
    font-weight: 400;
    padding: revert !important;
    margin: revert !important;
    justify-content: flex-start;
    width: 100%;
`
const TutorialFooter = styled.div`
    display: flex;
    justify-content: flex-end;
    grid-gap: 10px;
`

const TopBar = styled.div`
    padding: revert !important;
    padding: 20px !important;
    display: flex;
    align-items: flex-start;
    justify-content: flex-start;
    grid-gap: 15px;
    border-bottom: 1px solid ${(props) => props.theme.colors.greyScale2};
    width: fill-available;
`

const TopBarTitleBox = styled.div`
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    grid-gap: 10px;
    width: fill-available;
`

const SideBar = styled.div`
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    padding: revert !important;
    padding: 15px !important;
    grid-gap: 5px;
    width: 500px;
    border-right: 1px solid ${(props) => props.theme.colors.greyScale2};
    height: 100%;
    overflow-y: auto;
    overflow-x: hidden;

    &::-webkit-scrollbar {
        width: 8px; // Width of the scrollbar
    }

    &::-webkit-scrollbar-track {
        background: ${(props) =>
            props.theme.colors.greyScale1}; // Background of the scrollbar track
    }

    &::-webkit-scrollbar-thumb {
        background-color: ${(props) =>
            props.theme.colors.greyScale4}; // Color of the scrollbar thumb
        border-radius: 10px; // Roundness of the scrollbar thumb
        border: 2px solid ${(props) => props.theme.colors.greyScale1}; // Padding around the scrollbar thumb
    }

    scrollbar-width: thin; // For Firefox
    scrollbar-color: ${(props) => props.theme.colors.greyScale4}
        ${(props) => props.theme.colors.greyScale1}; // For Firefox
`

const SidebarTitle = styled.div<{
    selected?: boolean
}>`
    display: flex;

    font-size: 16px;
    font-weight: 300;
    color: ${(props) => props.theme.colors.greyScale6};
    width: fill-available;
    text-align: left;
    grid-gap: 10px;
    min-height: 50px;
    height: fit-content;
    align-items: center;
    justify-content: flex-start;
    padding: revert !important;
    padding: 5px 10px !important;
    cursor: pointer;

    &:hover {
        cursor: pointer;
        background: ${(props) => props.theme.colors.black};
        border-radius: 5px;
    }

    ${(props) =>
        props.selected &&
        css`
            background: ${(props) => props.theme.colors.greyScale2};
            border-radius: 5px;
        `}
`

const ChatFrame = styled.iframe`
    border: none;
    width: 100%;
    height: 100%;
    border-radius: 10px;
    border: 1px solid ${(props) => props.theme.colors.greyScale2};
`

const InlineIcon = styled.span<{}>`
    display: inline-block;
    align-items: center;
    justify-content: center;
    padding: revert !important;
    padding: 0px 5px !important;
    vertical-align: top;
`

const TutorialTextContainer = styled.div`
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    align-items: flex-start;
    color: ${(props) => props.theme.colors.greyScale7};
    font-size: 16px;
    font-weight: 400;
    padding: revert !important;
    padding-bottom: 50px !important;
`

const TutorialTextIntro = styled.div``

const TutorialTextListBox = styled.ul`
    padding: revert !important;
    margin-top: 5px !important;
`
const TutorialTextListBoxOrdered = styled.ol`
    padding: revert !important;
    margin-top: 5px !important;
`

const TutorialTextListEntry = styled.li`
    padding: revert !important;
    padding-top: 10px !important;
    line-height: 28px;

    &:first-child {
        padding-top: 5px !important;
    }

    a {
        color: ${(props) => props.theme.colors.prime1};
        text-decoration: underline;
    }
    strong {
        color: ${(props) => props.theme.colors.white};
        font-weight: 500;
    }
    code {
        color: ${(props) => props.theme.colors.warning};
        background: ${(props) => props.theme.colors.greyScale2};
        border-radius: 5px;
        border: 1px solid ${(props) => props.theme.colors.greyScale3};
        font-weight: 300;
        margin-left: 5px;
        padding: 0 5px;
        white-space: nowrap;
    }
`

const TutorialTexth1 = styled.div`
    font-weight: 300;
    padding-top: 30px !important;
    padding-bottom: 10px;
    color: ${(props) => props.theme.colors.greyScale6};
    font-size: 22px;
`

const TutorialTextSubTitle = styled.div`
    font-weight: 300;
    padding-top: 20px !important;
    padding-bottom: 10px;
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 18px;
`

const TutorialReadContainer = styled.div`
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
    height: 100%;
    position: relative;
    border-radius: 12px;
    overflow: hidden;
`

const TutorialContentIframe = styled.iframe<{
    iframeLoading: boolean
}>`
    height: 100%;
    width: 100%;
    border: none;
    position: absolute;
    z-index: 1;

    ${(props) =>
        props.iframeLoading &&
        css`
            z-index: -1;
        `}
`

const Tutorials = [
    // TODO
    {
        id: 'memexBasics',
        videoUrl: 'https://share.descript.com/embed/EHlzd48P5pw',
        title: 'Getting the basics',
        subTitle:
            'The minimum things you need to navigate Memex and get the basics',
        icon: 'memexIconOnly',
    },
    {
        id: 'savePages',
        videoUrl: 'https://share.descript.com/embed/EHlzd48P5pw',
        title: 'Quick Save & Search',
        subTitle:
            'How to quickly save anything and find it again with our full-text search',
        icon: 'heartEmpty',
    },
    //    TODO
    {
        id: 'organiseSpaces',
        videoUrl: 'https://share.descript.com/embed/nUlrcgejwj8',
        title: 'Organise & Share Spaces',
        subTitle:
            'Organise things with Spaces. Share or collaboratively curate them with others',
        icon: 'plus',
    },
    // TODO
    {
        id: 'annotatePages',
        videoUrl: 'https://share.descript.com/embed/RU3qtAJZyYj',
        title: 'Annotating Pages',
        subTitle: 'Highlight & annotate websites & PDFs',
        icon: 'highlight',
    },
    // TODO
    {
        id: 'saveImages',
        videoUrl: 'https://share.descript.com/embed/l0gxoMKTz1E',
        title: 'Working with Images',
        subTitle: 'How to add images to note, or save images from the web',
        icon: 'imageIcon',
    },

    {
        id: 'askAI',
        videoUrl: 'https://share.descript.com/embed/pmUXKxzOypM',
        title: 'Summarize & Ask AI',
        subTitle: 'How to use our AI to summarize articles, videos and PDFs',
        icon: 'stars',
    },
    {
        id: 'sharePages',
        videoUrl: 'https://share.descript.com/embed/kMfmY5y0h6M',
        title: 'Share annotated pages',
        subTitle:
            'Export or share annotated pages with people who do not use Memex',
        icon: 'copy',
    },
    {
        id: 'useMobileApp',
        videoUrl: 'https://share.descript.com/embed/Se7kr5yR4ZD',
        title: 'Memex on iOS & Android',
        subTitle: 'Save, annotate & summarise websites & videos on mobile',
        icon: 'phone',
    },
    {
        id: 'annotatePDFs',
        videoUrl: 'https://share.descript.com/embed/DikJKfzZqyo',
        title: 'Annotate & Share PDFs',
        subTitle: 'Take notes on and share url-based or local PDFs with others',
        icon: 'filePDF',
    },
    {
        id: 'annotateVideos',
        videoUrl: 'https://share.descript.com/embed/ex9smd7BmLt',
        title: 'Video Annotations & Summaries',
        subTitle: 'Annotate, Summarize, Snapshot and take notes on videos',
        icon: 'play',
    },
    {
        // should go to the template list and the template editor
        id: 'useTemplates',
        videoUrl: 'https://share.descript.com/embed/l8j4DPdO0nf',
        title: 'Copy & Paste Templates',
        subTitle: 'Use custom templates to export saved pages and notes',
        icon: 'copy',
    },
    {
        id: 'syncWithObsidianLogseq',
        videoUrl: 'https://share.descript.com/embed/ycYm6EaL6oV',
        title: 'Sync to Obsidian & Logseq',
        subTitle:
            'Live sync saved pages, notes and Spaces to Obsidian and Logseq',
        icon: 'reload',
    },
    // {
    //     id: 'syncWithReadwise',
    //     videoUrl: 'https://www.youtube.com/watch?v=3QnD2c4Xovk',
    //     title: 'Sync with Readwise',
    //     subTitle: 'Live sync your highlights and annotations to Readwise',
    //     icon: 'readwise',
    //     tutorialText: (
    //         <span>
    //             You can sync your annotations to Readwise. To set it up just go
    //             to the settings and then to "Import & Integrations" and then to
    //             "Readwise" and add your API key there.
    //         </span>
    //     ),
    // },
    // {
    //     id: 'useInbox',
    //     videoUrl: 'https://www.youtube.com/watch?v=3QnD2c4Xovk',
    //     title: 'Manage your GTD Inbox',
    //     subTitle: 'Live sync your highlights and annotations to Readwise',
    //     icon: 'inbox',
    //     tutorialText: (
    //         <span>
    //             The inbox is a way to work through saved items once more and
    //             quickly organise them. Navigate with up and down keys through
    //             the list then: - Use S to add them to a Space - Use C to cite
    //             them - Use N to add a note - Shift + Backspace to remove them
    //             from the inbox (also works to remove items from lists in
    //             general)
    //         </span>
    //     ),
    // },
]
