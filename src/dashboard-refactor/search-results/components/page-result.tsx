import type { JSX } from 'react'
import { whilePageKept } from '@worldbrain/memex-common/ts/consumption-progress/sessions'
import { runInBackground } from 'src/util/webextensionRPC'
import type { PageVersionsRemoteInterface } from 'src/page-versions/types'
import { pageVersions } from 'src/util/remote-functions-background'
import { isMemexPageAPdf } from '@worldbrain/memex-common/ts/page-indexing/utils'
import React, { PureComponent, createRef } from 'react'
import ResultSavedCopyButton from 'src/page-versions/ResultSavedCopyButton'
import WatchButton from 'src/watching/WatchButton'
import { webArchiveUrl } from 'src/page-versions/web-archive'
import styled, { css } from 'styled-components'
import ItemBox from '@worldbrain/memex-common/ts/common-ui/components/item-box'
import ItemBoxBottom, {
    ItemBoxBottomAction,
} from '@worldbrain/memex-common/ts/common-ui/components/item-box-bottom'

import Icon from '@worldbrain/memex-common/ts/common-ui/components/icon'
import * as icons from 'src/common-ui/components/design-library/icons'
import type {
    PageData,
    PageInteractionProps,
    PageResult,
    SearchType,
} from '../types'
import { TooltipBox } from '@worldbrain/memex-common/ts/common-ui/components/tooltip-box'
import ListsSegment from 'src/common-ui/components/result-item-spaces-segment'
import type { ListDetailsGetter } from 'src/annotations/types'
import { SPECIAL_LIST_IDS } from '@worldbrain/memex-common/ts/storage/modules/lists/constants'
import BlockContent from '@worldbrain/memex-common/ts/common-ui/components/block-content'
import { PopoutBox } from '@worldbrain/memex-common/ts/common-ui/components/popout-box'
import { YoutubeService } from '@worldbrain/memex-common/ts/services/youtube'
import { extractIdFromUrl } from '@worldbrain/memex-common/ts/utils/youtube-url'
import { youtubeResourceKey } from '@worldbrain/memex-common/ts/consumption-progress/progress'
import { formatVideoTime } from '@worldbrain/memex-common/ts/consumption-progress/progress'
import { FooterBar } from './page-result-footer'
import { YoutubeProgressTracker } from '@worldbrain/memex-common/ts/consumption-progress/youtube-tracker'
import { consumptionProgress } from 'src/util/remote-functions-background'
import { onProgressChange } from 'src/consumption-progress/changes'
import {
    completionCount,
    timesLabel,
} from '@worldbrain/memex-common/ts/consumption-progress/sessions'
import type { AnyConsumptionProgress } from '@worldbrain/memex-common/ts/consumption-progress/types'
import {
    readingPosition,
    readingResourceKey,
} from '@worldbrain/memex-common/ts/consumption-progress/progress'
import { PrimaryAction } from '@worldbrain/memex-common/ts/common-ui/components/PrimaryAction'

import CheckboxNotInput from 'src/common-ui/components/CheckboxNotInput'
import { UITaskState } from '@worldbrain/memex-common/ts/main-ui/types'
import CreationInfo from '@worldbrain/memex-common/ts/common-ui/components/creation-info'
import { sleepPromise } from 'src/util/promises'
import { getKeyName } from '@worldbrain/memex-common/ts/utils/os-specific-key-names'
import TutorialBox from '@worldbrain/memex-common/ts/common-ui/components/tutorial-box'

const MemexIcon = chrome.runtime.getURL('img/memex-icon.svg')

const ReadingProgressActions = styled.div`
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    font-size: 12px;
    color: ${(props) => props.theme.colors.greyScale6};
    background: ${(props) => props.theme.colors.greyScale1};
    border-radius: 6px;
    width: fit-content;
    margin: 4px 0;
`

const ProgressDetails = styled.div`
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
`

const ProgressMeta = styled.span`
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: ${(props) => props.theme.colors.greyScale6};
`

const ProgressMenu = styled.div`
    min-width: 180px;
    padding: 6px;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    border-radius: 8px;
    background: ${(props) => props.theme.colors.greyScale1};
`

const ProgressMenuButton = styled.button`
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: ${(props) => props.theme.colors.white};
    text-align: left;
    font: inherit;
    cursor: pointer;

    &:hover {
        background: ${(props) => props.theme.colors.greyScale3};
    }
`

const ProgressError = styled.div`
    padding: 7px 10px;
    color: ${(props) => props.theme.colors.prime1};
    font-size: 12px;
`

const ProgressMoreButton = styled.button`
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid transparent;
    border-radius: 5px;
    background: transparent;
    cursor: pointer;

    &:hover,
    &:focus-visible {
        border-color: ${(props) => props.theme.colors.greyScale3};
        background: ${(props) => props.theme.colors.greyScale2};
    }
`

export interface Props
    extends Omit<PageData, 'lists'>, PageResult, PageInteractionProps {
    getListDetailsById: ListDetailsGetter
    isSearchFilteredByList: boolean
    filteredbyListID?: number
    youtubeService: YoutubeService
    lists: number[]
    filterbyList: (listId: number) => void
    index: number
    showPopoutsForResultBox: (index: number) => void
    selectItem: (itemData: any, remove: boolean) => void
    shiftSelectItem: () => void
    isBulkSelected: boolean
    getRootElement: () => HTMLElement
    copyLoadingState: UITaskState
    inPageMode?: boolean
    resultsRef?: React.RefObject<HTMLDivElement>
    searchTerms?: string[]
    onMatchingTextToggleClick: React.MouseEventHandler
    renderPageCitations: () => JSX.Element
    renderSpacePicker: () => JSX.Element
    isNotesSidebarShown?: boolean
    isListsSidebarShown?: boolean
    searchType: SearchType
    hasNotes: boolean
    isInFocus?: boolean
    focusLockUntilMouseStart?: boolean
    onConsumptionProgressCleared: () => void
}

export default class PageResultView extends PureComponent<Props> {
    private youtubeProgressTracker?: YoutubeProgressTracker
    private stopListeningForProgress?: () => void
    /** Says when the words are in another version than the one first saved */
    private renderCopyMatch() {
        const { copyMatch } = this.props
        if (!copyMatch) {
            return null
        }
        const date = new Date(copyMatch.capturedAt).toLocaleDateString(
            undefined,
            { day: 'numeric', month: 'short', year: 'numeric' },
        )
        return (
            <CopyMatchLine
                onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    void runInBackground<PageVersionsRemoteInterface>().openPageVersion(
                        {
                            id: copyMatch.id,
                            url: this.fullUrl,
                        },
                    )
                }}
            >
                {copyMatch.kind === 'copy'
                    ? `Found in the copy of ${date}, not in what was first saved${
                          copyMatch.note ? `. ${copyMatch.note}` : ''
                      }`
                    : `Changed since: ${
                          copyMatch.note ?? 'not in the latest copy'
                      } (${date})`}
            </CopyMatchLine>
        )
    }

    private get fullUrl(): string {
        return this.props.type === 'pdf'
            ? (this.props.fullPdfUrl ?? this.props.fullUrl)
            : this.props.fullUrl
    }

    private startAgain = async (event: React.MouseEvent) => {
        const videoId = extractIdFromUrl(this.fullUrl)
        try {
            await consumptionProgress.restartConsumptionProgress({
                resourceKey:
                    videoId && !this.state.readingProgress
                        ? youtubeResourceKey(videoId)
                        : readingResourceKey(this.props.fullUrl),
            })
            await this.loadReadingPosition()
        } catch (error) {
            console.error('Could not start again', error)
            return
        }
        if (videoId && !this.state.readingProgress) {
            window.open(
                `https://www.youtube.com/watch?v=${videoId}&t=0s`,
                '_blank',
            )
        } else {
            this.props.onClick(event)
        }
    }

    private async countCompletions(progress: AnyConsumptionProgress) {
        this.setState({
            completions: completionCount(
                await consumptionProgress.listConsumptionSessions(),
                progress,
            ),
        })
    }

    private async loadReadingPosition() {
        try {
            const progress = await consumptionProgress.getReadingConsumptionProgress({
                // A PDF's own address, not where its file came from
                resourceKey: readingResourceKey(this.props.fullUrl),
            })
            this.setState({
                readingProgress: progress
                    ? {
                          positionRatio: progress.positionRatio,
                          pageNumber: progress.pageNumber,
                          pageCount: progress.pageCount,
                          completed: progress.completed,
                      }
                    : null,
            })
            const videoId = extractIdFromUrl(this.fullUrl)
            if (videoId) {
            const video = await consumptionProgress.getVideoConsumptionProgress({
                    resourceKey: youtubeResourceKey(videoId),
                })
                this.setState({
                    youtubeResumeSeconds: video?.positionSeconds ?? null,
                    youtubeDurationSeconds: video?.durationSeconds ?? null,
                    videoProgressCompleted: video?.completed ?? false,
                })
                if (video?.completed && !progress) {
                    await this.countCompletions(video)
                }
            }
            if (progress?.completed) {
                await this.countCompletions(progress)
            }
        } catch (error) {
            console.error('Could not load reading progress', error)
        }
    }

    state = {
        matchingTextContainerHeight: 100,
        confirmRemoveFromList: false,
        showVideoFullSize: false,
        youtubeResumeSeconds: null as number | null,
        youtubeDurationSeconds: null as number | null,
        videoProgressCompleted: false,
        completions: 0,
        tutorialId: null,
        showFooterBar: false,
        searchTermMatches: null,
        hoveredMouse: false,
        isWatchMenuOpen: false,
        clearProgressState: 'pristine' as 'pristine' | 'running' | 'error',
        isProgressMenuOpen: false,
        readingProgress: null as {
            positionRatio: number
            pageNumber?: number | null
            pageCount?: number | null
            completed: boolean
        } | null,
    }

    private clearProgress = async () => {
        this.setState({ clearProgressState: 'running' })
        try {
            const resourceKey = readingResourceKey(this.props.fullUrl)
            const videoId = extractIdFromUrl(this.fullUrl)
            const videoKey = videoId ? youtubeResourceKey(videoId) : null
            const [reading, video] = await Promise.all([
                consumptionProgress.getReadingConsumptionProgress({ resourceKey }),
                videoKey
                    ? consumptionProgress.getVideoConsumptionProgress({
                          resourceKey: videoKey,
                      })
                    : Promise.resolve(null),
            ])
            if (reading) {
                await consumptionProgress.deleteReadingConsumptionProgress({
                    resourceKey,
                })
            }
            if (video && videoKey) {
                await consumptionProgress.deleteConsumptionProgress({
                    resourceKey: videoKey,
                })
            }
            this.setState({
                clearProgressState: 'pristine',
                readingProgress: null,
                youtubeResumeSeconds: null,
                youtubeDurationSeconds: null,
                videoProgressCompleted: false,
            })
            this.props.onConsumptionProgressCleared()
        } catch (error) {
            console.error('Could not clear consumption progress', error)
            this.setState({ clearProgressState: 'error' })
        }
    }

    private resumeReading = async (event: React.MouseEvent) => {
        const videoId = extractIdFromUrl(this.fullUrl)
        if (!videoId || this.state.youtubeResumeSeconds == null) {
            // The same way as opening the page, which knows where a PDF is
            this.props.onResumeClick(event)
            return
        }
        // Asked for now: it moves on as the video is watched in this card
        const progress = await consumptionProgress.getVideoConsumptionProgress({
            resourceKey: youtubeResourceKey(videoId),
        })
        window.open(
            `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${Math.floor(progress?.positionSeconds ?? 0)}s`,
            '_blank',
            'noopener',
        )
    }

    private toggleProgressMenu = (event: React.MouseEvent) => {
        event.preventDefault()
        event.stopPropagation()
        this.setState((state) => ({
            isProgressMenuOpen: !state.isProgressMenuOpen,
        }))
    }

    private renderProgressMenu() {
        if (!this.state.isProgressMenuOpen) return null
        return (
            <PopoutBox
                targetElementRef={this.progressMenuButtonRef.current}
                placement="bottom-end"
                offsetX={8}
                strategy="fixed"
                getPortalRoot={this.props.getRootElement}
                closeComponent={() => this.setState({ isProgressMenuOpen: false })}
            >
                <ProgressMenu
                    role="menu"
                    aria-label="Consumption progress actions"
                    data-testid="consumption-progress-menu"
                >
                    {this.state.clearProgressState === 'error' && (
                        <ProgressError role="alert">
                            Could not clear progress. Try again.
                        </ProgressError>
                    )}
                    <ProgressMenuButton
                        type="button"
                        role="menuitem"
                        data-testid="consumption-progress-clear"
                        disabled={this.state.clearProgressState === 'running'}
                        onClick={(event) => {
                            event.preventDefault()
                            event.stopPropagation()
                            void this.clearProgress()
                        }}
                    >
                        {this.state.clearProgressState === 'running'
                            ? 'Clearing…'
                            : this.state.clearProgressState === 'error'
                              ? 'Retry clear'
                              : 'Clear progress'}
                    </ProgressMenuButton>
                </ProgressMenu>
            </PopoutBox>
        )
    }

    private progressMenuButtonRef = React.createRef<HTMLButtonElement>()

    static ALT_KEY =
        getKeyName({ key: 'alt' }).charAt(0).toUpperCase() +
        getKeyName({ key: 'alt' }).slice(1)

    private maxMatchingTextContainerHeight = 200
    spacePickerButtonRef = React.createRef<HTMLDivElement>()
    spacePickerBarRef = React.createRef<HTMLDivElement>()
    copyPasteronPageButtonRef = React.createRef<HTMLDivElement>()
    itemBoxRef = React.createRef<HTMLDivElement>() // Assuming ItemBox renders a div element
    citeMenuButtonRef = React.createRef<HTMLDivElement>()

    private matchingTextContainerObserver: ResizeObserver
    private get domain(): string {
        let fullUrl: URL
        try {
            fullUrl = new URL(this.fullUrl)
        } catch (err) {
            return ''
        }

        if (fullUrl.protocol.startsWith('http')) {
            return decodeURIComponent(fullUrl.hostname.replace('www.', ''))
        } else if (fullUrl.protocol === 'file:') {
            return decodeURIComponent(fullUrl.pathname)
        }
        return ''
    }

    componentDidUpdate(prevProps: Props) {
        if (this.props.isInFocus && !prevProps.isInFocus) {
            this.setupKeyListener()
            if (this.props.hoverState !== 'main-content') {
                const itemBox = this.itemBoxRef.current
                if (itemBox && !this.props.hoverState) {
                    itemBox.scrollIntoView({ block: 'center' })
                }
            }
        } else if (!this.props.isInFocus && prevProps.isInFocus) {
            this.removeKeyListener()
        }
    }

    componentDidMount() {
        void this.loadReadingPosition()
        this.stopListeningForProgress = onProgressChange((keys) => {
            const videoId = extractIdFromUrl(this.fullUrl)
            if (
                keys.includes(readingResourceKey(this.props.fullUrl)) ||
                (videoId && keys.includes(youtubeResourceKey(videoId)))
            ) {
                void this.loadReadingPosition()
                void this.youtubeProgressTracker?.refresh()
            }
        })
        this.updateMatchingTextContainerHeight()
        this.matchingTextContainerObserver = new ResizeObserver((entries) => {
            for (let entry of entries) {
                this.updateMatchingTextContainerHeight()
            }
        })

        const matchingTextContainer = document.getElementById(
            'matching-text-container',
        )
        if (matchingTextContainer) {
            this.matchingTextContainerObserver.observe(matchingTextContainer)
        }

        this.getMatches(this.props.text)
    }

    private isAnyModalOpen() {
        const isOpen =
            this.props.listPickerShowStatus != 'hide' ||
            this.props.isCopyPasterShown
        return isOpen
    }

    updateMatchingTextContainerHeight = async () => {
        await sleepPromise(50)

        const matchingTextContainer = document.getElementById(
            'matching-text-container-' + this.props.index,
        )

        if (matchingTextContainer) {
            this.setState({
                matchingTextContainerHeight: matchingTextContainer.scrollHeight,
            })
        }
    }

    componentWillUnmount() {
        this.removeKeyListener()
        this.stopListeningForProgress?.()
        void this.youtubeProgressTracker?.stop()
        if (this.matchingTextContainerObserver) {
            this.matchingTextContainerObserver.disconnect()
        }
    }

    setupKeyListener = () => {
        document.addEventListener('keydown', this.handleKeyDown)
    }

    removeKeyListener = () => {
        document.removeEventListener('keydown', this.handleKeyDown)
    }

    handleKeyDown = (event: KeyboardEvent) => {
        if (!this.props.isInFocus) return
        if (document.getElementById('popout-boxes') != null) {
            return
        } else {
            switch (event.key) {
                case 's':
                    // Perform action for "s" key
                    this.props.showPopoutsForResultBox(this.props.index)
                    this.props.onListPickerFooterBtnClick(event as any)
                    break
                case 'c':
                    // Perform action for "c" key
                    if (event.shiftKey) {
                        this.props.onCopyPasterDefaultExecute(event as any)
                        break
                    } else {
                        this.props.onCopyPasterBtnClick?.(event as any)
                        break
                    }
                    break
                case 'y':
                    // Perform action for "y" key
                    this.props.onAIResultBtnClick(event as any)
                    break
                    break
                case 'd':
                    // Perform action for "n" key
                    this.props.onNotesBtnClick(event as any)
                    break
                    break
                case 'ArrowRight':
                    // Perform action for "n" key
                    this.props.onNotesBtnClick(event as any)
                    break
                    break
                case 'ArrowLeft':
                    // Perform action for "n" key
                    this.props.onNotesBtnClick(event as any)
                    break
                    break
                case 'Enter':
                    if (this.props.editTitleState == null) {
                        if (event.shiftKey) {
                            event.stopPropagation()
                            // Perform action for "shift+Enter" key
                            const itemData = {
                                url: this.props.normalizedUrl,
                                title: this.props.fullTitle,
                                type: 'page',
                            }
                            if (this.props.isBulkSelected) {
                                this.props.selectItem(itemData, true)
                            } else {
                                this.props.selectItem(itemData, false)
                            }
                        } else {
                            // Perform action for "Enter" key
                            event.stopPropagation()
                            this.props.onClick(event as any)
                            break
                        }
                    }
                    break
                case 'Backspace':
                    if (event.shiftKey) {
                        event.stopPropagation()
                        // Perform action for "shift+Enter" key
                        this.props.onRemoveFromListBtnClick(event as any)
                    } else {
                        // Perform action for "Enter" key
                        event.stopPropagation()
                        this.props.onTrashBtnClick(false)
                        break
                    }
                    // Perform action for "Backspace" key
                    break
                default:
                    break
            }
        }
    }

    private spacePickerRef = createRef<HTMLElement>()
    private settingsButtonRef = createRef<HTMLElement>()
    private tutorialButtonRef = createRef<HTMLElement>()

    private get hasNotes(): boolean {
        return this.props.hasNotes || this.props.totalAnnotationCount > 0
    }

    private get hasLists(): boolean {
        const userLists = this.props.lists.filter(
            (listId) =>
                !Object.values(SPECIAL_LIST_IDS).includes(listId) &&
                listId !== this.props.filteredbyListID,
        )
        return userLists.length > 0
    }

    private get displayLists(): Array<{
        id: number
        name: string | JSX.Element
        isShared: boolean
        type: 'page-link' | 'user-list' | 'special-list'
    }> {
        return this.props.lists
            .map((id) => ({
                id,
                ...this.props.getListDetailsById(id),
            }))
            .filter(
                (list) =>
                    list.type !== 'page-link' &&
                    !Object.values(SPECIAL_LIST_IDS).includes(list.id) &&
                    list.id !== this.props.filteredbyListID,
            )
    }

    private listPickerBtnClickHandler(event: React.MouseEvent) {
        if (this.props.listPickerShowStatus === 'footer') {
            return this.props.onListPickerFooterBtnClick(event)
        }
        return this.props.onListPickerBarBtnClick
    }

    private renderPageCitationsDropdown() {
        if (this.props.isCopyPasterShown) {
            return (
                <PopoutBox
                    targetElementRef={this.copyPasteronPageButtonRef.current}
                    placement={'bottom-end'}
                    offsetX={10}
                    strategy={'fixed'}
                    closeComponent={(event) => {
                        this.props.onCopyPasterBtnClick(event)
                        this.props.onUnhover(event)
                        this.setState({ hoveredMouse: false })
                    }}
                    getPortalRoot={this.props.getRootElement}
                >
                    {this.props.renderPageCitations()}
                </PopoutBox>
            )
        }
    }

    private renderSpacePicker() {
        if (this.props.listPickerShowStatus === 'lists-bar') {
            return (
                <PopoutBox
                    targetElementRef={this.spacePickerBarRef.current}
                    placement={'bottom-end'}
                    offsetX={10}
                    closeComponent={(event) => {
                        this.listPickerBtnClickHandler(event)
                        this.props.onUnhover(event)
                        this.setState({ hoveredMouse: false })
                    }}
                    strategy={'fixed'}
                    getPortalRoot={this.props.getRootElement}
                    instaClose
                >
                    {this.props.renderSpacePicker()}
                </PopoutBox>
            )
        }

        if (this.props.listPickerShowStatus === 'footer') {
            return (
                <PopoutBox
                    targetElementRef={this.spacePickerButtonRef.current}
                    placement={'bottom-start'}
                    offsetX={10}
                    closeComponent={(event) => {
                        this.listPickerBtnClickHandler(event)
                        this.props.onUnhover(event)
                        this.setState({ hoveredMouse: false })
                    }}
                    strategy={'fixed'}
                    getPortalRoot={this.props.getRootElement}
                    instaClose
                >
                    {this.props.renderSpacePicker()}
                </PopoutBox>
            )
        }
    }

    /** One of the icons shown over a result on hover */
    private renderActionButton(
        tooltipText: React.ReactNode,
        filePath: string,
        onClick: (event: React.MouseEvent) => void,
        size = '20px',
    ) {
        return (
            <TooltipBox
                tooltipText={tooltipText}
                placement="bottom"
                getPortalRoot={this.props.getRootElement}
            >
                <Icon
                    heightAndWidth={size}
                    filePath={filePath}
                    onClick={(event) => {
                        // Not also a click on the result itself
                        event.preventDefault()
                        event.stopPropagation()
                        onClick(event)
                    }}
                />
            </TooltipBox>
        )
    }

    private renderVideoResizeButton() {
        if (!this.props.fullUrl.includes('youtube.com')) {
            return
        }
        const isFullSize = this.state.showVideoFullSize
        return this.renderActionButton(
            isFullSize ? 'Minimize Video' : 'Maximize Video',
            isFullSize ? icons.compress : icons.expand,
            () => this.setState({ showVideoFullSize: !isFullSize }),
            '22px',
        )
    }

    private renderRemoveFromListBtn(): JSX.Element {
        if (
            !this.props.isSearchFilteredByList ||
            this.props.hoverState == null
        ) {
            return undefined
        }

        if (this.state.confirmRemoveFromList) {
            return this.renderActionButton(
                'Confirm',
                icons.check,
                (event) => this.props.onRemoveFromListBtnClick(event),
                '22px',
            )
        }

        return this.renderActionButton(
            <span>
                Remove from{' '}
                {this.props.filteredbyListID === SPECIAL_LIST_IDS.INBOX
                    ? 'Inbox'
                    : 'Space'}
                <br />
                <strong>+ shift + Click</strong> or{' '}
                <strong>+ shift + Backspace</strong> to remove without
                confirmation
            </span>,
            icons.removeX,
            (event) => {
                if (event.shiftKey) {
                    this.props.onRemoveFromListBtnClick(event)
                }
                this.setState({ confirmRemoveFromList: true })
            },
            '22px',
        )
    }

    private renderBulkSelectBtn(): JSX.Element {
        if (this.props.hoverState == null && !this.props.isBulkSelected) {
            return undefined
        }

        return (
            <TooltipBox
                tooltipText={<span>Multi Select Items</span>}
                placement="bottom"
                getPortalRoot={this.props.getRootElement}
            >
                <BulkSelectButtonBox>
                    <CheckboxNotInput
                        isChecked={this.props.isBulkSelected}
                        onClick={(
                            event: React.MouseEvent<HTMLInputElement>,
                        ) => {
                            if (event.nativeEvent.shiftKey) {
                                this.props.shiftSelectItem()
                                event.preventDefault()
                                event.stopPropagation()
                            } else {
                                const itemData = {
                                    url: this.props.normalizedUrl,
                                    title: this.props.fullTitle,
                                    type: 'page',
                                }
                                if (this.props.isBulkSelected) {
                                    this.props.selectItem(itemData, true)
                                } else {
                                    this.props.selectItem(itemData, false)
                                }
                                event.preventDefault()
                                event.stopPropagation()
                            }
                        }}
                        size={16}
                    />
                </BulkSelectButtonBox>
            </TooltipBox>
        )
    }

    private renderNotesLabel() {
        const count = this.props.totalAnnotationCount
        // Too narrow for words with both sidebars open
        const isNarrow =
            this.props.isNotesSidebarShown && this.props.isListsSidebarShown
        return (
            <NotesCounterTitle>
                <Icon
                    heightAndWidth="16px"
                    icon={count > 0 ? 'commentFull' : 'commentAdd'}
                    hoverOff
                />
                {!isNarrow && (count > 0 ? 'Notes' : 'Add Notes')}
            </NotesCounterTitle>
        )
    }

    private renderSpacesButton(): ItemBoxBottomAction[] {
        return [
            {
                key: 'add-spaces-btn',
                image: 'plus',
                imageColor: 'prime1',
                ButtonText: 'Spaces',
                iconSize: '14px',
                onClick: (event) => {
                    this.props.showPopoutsForResultBox(this.props.index)
                    this.props.onListPickerFooterBtnClick(event)
                },
                buttonRef: this.spacePickerButtonRef,
                active: this.props.listPickerShowStatus === 'footer',
            },
        ]
    }

    renderTutorialBox = () => {
        if (this.state.tutorialId !== null) {
            return (
                <TutorialBox
                    tutorialId={this.state.tutorialId}
                    getRootElement={this.props.getRootElement}
                    isHeadless
                    onTutorialClose={() => this.setState({ tutorialId: null })}
                />
            )
        }
    }

    private calcFooterActions(): ItemBoxBottomAction[] {
        return [
            {
                key: 'add-spaces-to-note-btn',
                image: 'plus',
                onClick: (e) => {
                    if (e.altKey) {
                        this.setState({
                            tutorialId: 'organiseSpaces',
                        })
                    } else {
                        this.props.showPopoutsForResultBox(this.props.index)
                        this.props.onListPickerFooterBtnClick(e)
                    }
                },
                tooltipText: (
                    <TooltipContent>
                        <TooltipContentBox>
                            Add to Space(s)
                            <div>
                                <strong>
                                    {PageResultView.ALT_KEY} + Click
                                </strong>
                                for tutorials
                            </div>
                        </TooltipContentBox>
                    </TooltipContent>
                ),
                ButtonText:
                    !(
                        this.props.isNotesSidebarShown &&
                        this.props.isListsSidebarShown
                    ) && 'Spaces',
                active: this.props.listPickerShowStatus === 'footer',
                buttonRef: this.spacePickerButtonRef,
                showKeyShortcut: this.props.isInFocus && 'S',
            },
            {
                key: 'copy-paste-page-btn',
                image:
                    this.props.copyLoadingState === 'success'
                        ? 'check'
                        : 'copy',
                isLoading: this.props.copyLoadingState === 'running',
                buttonRef: this.copyPasteronPageButtonRef,
                ButtonText:
                    !(
                        this.props.isNotesSidebarShown &&
                        this.props.isListsSidebarShown
                    ) && 'Share',

                onClick: (e) => {
                    if (e.altKey) {
                        this.setState({
                            tutorialId: 'useTemplates',
                        })
                    } else if (e.shiftKey) {
                        this.props.onCopyPasterDefaultExecute(e)
                    } else {
                        this.props.onCopyPasterBtnClick(e)
                    }
                },
                tooltipText: (
                    <TooltipContent>
                        <TooltipContentBox>
                            Copy with Template or Share Link
                            <span>
                                <strong>Shift + Click</strong>
                                to use default template
                            </span>
                            <div>
                                <strong>
                                    {PageResultView.ALT_KEY} + Click
                                </strong>
                                for tutorials
                            </div>
                        </TooltipContentBox>
                    </TooltipContent>
                ),
                active: this.props.isCopyPasterShown,
                showKeyShortcut: this.props.isInFocus && 'C',
            },
            {
                key: 'ask-ai-on-page-btn',
                image: 'stars',
                onClick: (e) => {
                    if (e.altKey) {
                        this.setState({
                            tutorialId: 'askAI',
                        })
                    } else {
                        this.props.onAIResultBtnClick(e)
                    }
                },
                tooltipText: (
                    <TooltipContent>
                        <TooltipContentBox>
                            <span>'Ask AI & Summarise page'</span>
                            <div>
                                <strong>
                                    {PageResultView.ALT_KEY} + Click
                                </strong>
                                for tutorials
                            </div>
                        </TooltipContentBox>
                    </TooltipContent>
                ),
                ButtonText:
                    !(
                        this.props.isNotesSidebarShown &&
                        this.props.isListsSidebarShown
                    ) && 'Ask AI',
                buttonRef: null,
                showKeyShortcut: this.props.isInFocus && 'Y',
            },
            {
                key: 'expand-notes-btn',
                ButtonText: this.renderNotesLabel(),
                imageColor:
                    this.props.totalAnnotationCount > 0 ? 'prime1' : null,

                onClick: (e) => {
                    if (e.altKey) {
                        this.setState({
                            tutorialId: 'annotatePages',
                        })
                    } else {
                        this.props.onNotesBtnClick(e)
                    }
                },
                tooltipText: (
                    <TooltipContent>
                        <TooltipContentBox>
                            Add/View Notes
                            <span>
                                <strong>Shift + Click</strong>
                                to open inline
                            </span>
                            <div>
                                <strong>
                                    {PageResultView.ALT_KEY} + Click
                                </strong>
                                for tutorials
                            </div>
                        </TooltipContentBox>
                    </TooltipContent>
                ),
                showKeyShortcut: this.props.isInFocus && 'D',
            },
        ]
    }

    renderToggleMatchesButton() {
        if (this.state.matchingTextContainerHeight < 200) {
            return null
        }

        return (
            <MatchingTextViewToggle
                showAll={this.props.showAllResults}
                onClick={this.props.onMatchingTextToggleClick}
            >
                {this.props.showAllResults
                    ? 'Disable Scrolling'
                    : 'Click to Scroll Matches'}
            </MatchingTextViewToggle>
        )
    }

    getMatches = (text: string) => {
        if (this.props.searchTerms.length === 0) {
            return
        }
        const regex = new RegExp(
            `\\b(${this.props.searchTerms.join('|')})\\b`,
            'gi',
        )
        const matches = [...text.matchAll(regex)]
        this.setState({
            searchTermMatches: matches || null,
        })
        return regex
    }

    processPageText(text: string) {
        const matches = this.state.searchTermMatches
        const regex = new RegExp(
            `\\b(${this.props.searchTerms.join('|')})\\b`,
            'gi',
        )

        const chunks = matches.map((match) => {
            const index = match.index || 0
            let beforeIndex = index
            let afterIndex = index + match[0].length
            let beforeWordCount = 0
            let afterWordCount = 0

            // Move backwards from the match index to find the start of the chunk
            while (beforeIndex > 0 && beforeWordCount < 20) {
                beforeIndex--
                if (text[beforeIndex] === ' ' || text[beforeIndex] === '\n') {
                    beforeWordCount++
                } else if (['.', '!', '?'].includes(text[beforeIndex])) {
                    beforeIndex++ // Move back to include the punctuation in the chunk
                    break // Stop if sentence-ending punctuation is found
                }
            }

            // Move forwards from the end of the match index to find the end of the chunk
            while (afterIndex < text.length && afterWordCount < 15) {
                if (text[afterIndex] === ' ' || text[afterIndex] === '\n') {
                    afterWordCount++
                } else if (['.', '!', '?'].includes(text[afterIndex])) {
                    afterWordCount++ // Include the punctuation in the word count
                }
                afterIndex++
                if (['.', '!', '?'].includes(text[afterIndex - 1])) {
                    break // Stop if sentence-ending punctuation is found
                }
            }

            // Extract the chunk of text around the match
            return text.substring(beforeIndex, afterIndex)
        })

        return chunks.map((chunk, i) => (
            <React.Fragment key={i}>
                <ResultTextString>
                    {chunk.split(regex).map((part, index, array) =>
                        index < array.length - 1 &&
                        array[index + 1]?.match(regex)?.length > 0 ? (
                            <React.Fragment key={index}>
                                {part}
                                <HighlightedTerm>
                                    {array[index + 1].match(regex)}
                                </HighlightedTerm>
                            </React.Fragment>
                        ) : (
                            part.replace(regex, '')
                        ),
                    )}
                </ResultTextString>
                {i < chunks.length - 1 && (
                    <ResultTextStringSepararator>
                        ...
                    </ResultTextStringSepararator>
                )}
            </React.Fragment>
        ))
    }

    private renderDeleteButton() {
        return this.renderActionButton(
            <span>
                Delete from Memex
                <br />
                <strong>+ shift</strong>to delete without confirmation
            </span>,
            icons.trash,
            (event) => this.props.onTrashBtnClick(event.shiftKey),
        )
    }

    private renderSavedCopyButton() {
        // PDFs are not copied: the file itself is kept
        if (isMemexPageAPdf({ url: this.fullUrl })) {
            return null
        }
        return (
            <ResultSavedCopyButton
                url={this.fullUrl}
                pageVersions={pageVersions}
                getRootElement={this.props.getRootElement}
            />
        )
    }

    private renderWatchButton() {
        // Nor rechecked, and a PDF's address here is not that of its page
        if (isMemexPageAPdf({ url: this.fullUrl })) {
            return null
        }
        return (
            <WatchButton
                look="icon"
                target={{ pageUrl: this.fullUrl }}
                watching={pageVersions}
                getRootElement={this.props.getRootElement}
                onMenuToggle={(isWatchMenuOpen) =>
                    this.setState({ isWatchMenuOpen })
                }
            />
        )
    }

    private renderWebArchiveButton() {
        // An uploaded PDF's address is a private link to the file
        const url =
            this.props.type !== 'pdf' &&
            webArchiveUrl(this.fullUrl, this.props.displayTime)
        if (!url) {
            return null
        }
        return this.renderActionButton('View in Web Archive', icons.globe, () =>
            window.open(url, '_blank', 'noopener,noreferrer'),
        )
    }

    private renderEditButton() {
        return this.renderActionButton('Edit Title', icons.edit, () =>
            this.props.onEditTitleChange(
                this.props.normalizedUrl,
                this.props.fullTitle ?? this.props.normalizedUrl,
            ),
        )
    }

    hoverTimeout = null

    onMainContentHover = (event) => {
        if (!this.props.focusLockUntilMouseStart) {
            this.setState({ hoveredMouse: true })
            if (this.hoverTimeout) {
                clearTimeout(this.hoverTimeout)
                this.hoverTimeout = null
                this.props.onMainContentHover(event)
                return
            }

            if (this.hoverTimeout) {
                clearTimeout(this.hoverTimeout)
            }
            this.hoverTimeout = setTimeout(() => {
                this.props.onMainContentHover(event)
            }, 50)
        }
    }

    onUnhover = (event) => {
        if (!this.props.focusLockUntilMouseStart && !this.isAnyModalOpen()) {
            this.setState({ hoveredMouse: false })
            if (this.hoverTimeout) {
                clearTimeout(this.hoverTimeout)
                this.hoverTimeout = null
            }
            this.props.onUnhover(event)
        }
    }

    renderListsSegment = () => {
        return (
            <ListsSegment
                lists={this.displayLists}
                onListClick={(listId) => {
                    this.props.filterbyList(listId)
                }}
                onEditBtnClick={this.props.onListPickerBarBtnClick}
                renderSpacePicker={
                    this.props.listPickerShowStatus === 'lists-bar'
                        ? this.renderSpacePicker
                        : null
                }
                filteredbyListID={this.props.filteredbyListID}
                padding={'0px 20px 0px 20px'}
                spacePickerButtonRef={this.spacePickerBarRef}
            />
        )
    }

    render() {
        return (
            <ItemBox
                onMouseEnter={this.onMainContentHover}
                onMouseLeave={this.onUnhover}
                active={this.props.activePage}
                firstDivProps={{
                    // onMouseLeave: this.props.onUnhover,
                    onDragStart:
                        !this.props.isCopyPasterShown && this.props.onPageDrag,
                    onDragEnd:
                        !this.props.isCopyPasterShown && this.props.onPageDrop,
                }}
                hoverState={this.props.isInFocus || this.state.hoveredMouse}
                onRef={this.itemBoxRef} // Passing the ref as a prop
            >
                <StyledPageResult>
                    <PageContentBox
                        tabIndex={-1}
                        hasSpaces={this.displayLists.length > 0}
                    >
                        {(this.props.hoverState != null ||
                            this.state.isWatchMenuOpen ||
                            this.props.isBulkSelected) && (
                            <PageActionBox inPageMode={this.props.inPageMode}>
                                {(this.props.hoverState != null ||
                                    this.state.isWatchMenuOpen) && (
                                    <ExtraButtonsActionBar>
                                        {this.renderWatchButton()}
                                        {this.renderSavedCopyButton()}
                                        {this.renderWebArchiveButton()}
                                        {this.renderEditButton()}
                                        {this.renderVideoResizeButton()}
                                        {this.renderDeleteButton()}
                                        {this.renderRemoveFromListBtn()}
                                    </ExtraButtonsActionBar>
                                )}

                                {this.renderBulkSelectBtn()}
                            </PageActionBox>
                        )}
                        <BlockContent
                            type={this.props.type}
                            normalizedUrl={this.props.normalizedUrl}
                            originalUrl={this.fullUrl}
                            onClick={(event) => {
                                this.props.onClick(event)
                            }}
                            fullTitle={this.props.fullTitle}
                            pdfUrl={this.props.fullPdfUrl}
                            favIcon={this.props.favIconURI}
                            showVideoFullScreen={this.state.showVideoFullSize}
                            inPageMode={this.props.inPageMode}
                            // The overlay on web pages can't hold the player
                            contextLocation={
                                this.props.inPageMode ? undefined : 'dashboard'
                            }
                            youtubeService={this.props.youtubeService}
                            youtubeProgressLabel={null}
                            youtubePlayerEvents={{
                                onReady: (event) => {
                                    const player = event.target
                                    if (!player || this.youtubeProgressTracker) {
                                        return
                                    }
                                    const resourceKey = youtubeResourceKey(
                                        extractIdFromUrl(this.fullUrl),
                                    )
                                    this.youtubeProgressTracker =
                                        new YoutubeProgressTracker({
                                            resourceKey,
                                            player,
                                            store: {
                                                getVideo: (key) =>
                                                    consumptionProgress.getVideoConsumptionProgress(
                                                        { resourceKey: key },
                                                    ),
                                                saveVideo: whilePageKept(
                                                    () =>
                                                        consumptionProgress.isPageKept(
                                                            {
                                                                url: this.props
                                                                    .fullUrl,
                                                            },
                                                        ),
                                                    (value) =>
                                                        consumptionProgress.setVideoConsumptionProgress(
                                                            value,
                                                        ),
                                                ),
                                            },
                                        })
                                    void this.youtubeProgressTracker.start()
                                },
                                onStateChange: (event: { data: number }) => {
                                    void this.youtubeProgressTracker?.save(event.data !== 1).catch(console.error)
                                },
                            }}
                            mainContentHover={
                                this.props.hoverState != null
                                    ? this.props.hoverState
                                    : undefined
                            }
                            renderCreationInfo={() => {
                                return this.props.displayTime ? (
                                    <CreationInfo
                                        createdWhen={this.props.displayTime}
                                    />
                                ) : null
                            }}
                            memexIcon={MemexIcon}
                            getRootElement={this.props.getRootElement}
                            onEditTitleChange={(changedTitle) => {
                                this.props.onEditTitleChange(
                                    this.props.normalizedUrl,
                                    changedTitle,
                                )
                            }}
                            onEditTitleSave={(changedTitle) => {
                                this.props.onEditTitleSave(
                                    this.props.normalizedUrl,
                                    changedTitle,
                                )
                            }}
                            editTitleState={this.props.editTitleState}
                        />
                        {(this.state.readingProgress ||
                            this.state.youtubeResumeSeconds != null) && (
                            <ReadingProgressActions data-testid="consumption-progress-actions">
                                <ProgressDetails>
                                {this.state.readingProgress && (
                                    <ProgressMeta data-testid="reading-progress-status">
                                        {this.state.readingProgress.completed
                                            ? `Reading completed${timesLabel(this.state.completions)}`
                                            : `Reading position · Resume at ${readingPosition(this.state.readingProgress)}`}
                                    </ProgressMeta>
                                )}
                                {!this.state.readingProgress &&
                                    this.state.youtubeResumeSeconds != null && (
                                        <ProgressMeta data-testid="video-progress-status">
                                            <Icon
                                                filePath={icons.clock}
                                                heightAndWidth="14px"
                                                hoverOff
                                            />
                                            {this.state.videoProgressCompleted
                                                ? `Video · Watched${timesLabel(this.state.completions)}`
                                                : `Video · Resume from ${formatVideoTime(this.state.youtubeResumeSeconds)}${
                                                      this.state.youtubeDurationSeconds != null &&
                                                      this.state.youtubeDurationSeconds > 0
                                                          ? ` of ${formatVideoTime(this.state.youtubeDurationSeconds)}`
                                                          : ''
                                                  }`}
                                        </ProgressMeta>
                                    )}
                                {this.state.clearProgressState === 'error' && (
                                    <ProgressError role="alert">
                                        Could not clear progress. Try again.
                                    </ProgressError>
                                )}
                                </ProgressDetails>
                                {this.state.readingProgress &&
                                    !this.state.readingProgress.completed && (
                                        <div data-testid="reading-resume">
                                            <PrimaryAction
                                                label="Resume"
                                                icon="play"
                                                type="tertiary"
                                                size="small"
                                                onClick={(event) => {
                                                    event.preventDefault()
                                                    event.stopPropagation()
                                                    this.resumeReading(event)
                                                }}
                                            />
                                        </div>
                                    )}
                                {(this.state.readingProgress
                                    ? this.state.readingProgress.completed
                                    : this.state.videoProgressCompleted) && (
                                    <div data-testid="consumption-again">
                                        <PrimaryAction
                                            label={
                                                this.state.readingProgress
                                                    ? 'Read again'
                                                    : 'Watch again'
                                            }
                                            icon="play"
                                            type="tertiary"
                                            size="small"
                                            onClick={(event) => {
                                                event.preventDefault()
                                                event.stopPropagation()
                                                void this.startAgain(event)
                                            }}
                                        />
                                    </div>
                                )}
                                {!this.state.readingProgress &&
                                    this.state.youtubeResumeSeconds != null &&
                                    !this.state.videoProgressCompleted && (
                                        <div data-testid="video-resume">
                                            <PrimaryAction
                                                label="Resume"
                                                icon="play"
                                                type="tertiary"
                                                size="small"
                                                onClick={(event) => {
                                                    event.preventDefault()
                                                    event.stopPropagation()
                                                    this.resumeReading(event)
                                                }}
                                            />
                                        </div>
                                    )}
                                <ProgressMoreButton
                                    ref={this.progressMenuButtonRef}
                                    type="button"
                                    aria-label="Progress actions"
                                    aria-haspopup="menu"
                                    aria-expanded={this.state.isProgressMenuOpen}
                                    onClick={this.toggleProgressMenu}
                                >
                                    <Icon
                                        filePath={icons.dots}
                                        heightAndWidth="16px"
                                        hoverOff
                                    />
                                </ProgressMoreButton>
                                {this.renderProgressMenu()}
                            </ReadingProgressActions>
                        )}
                    </PageContentBox>
                    {this.displayLists.length > 0 && (
                        <ListSegmentContainer>
                            {this.renderListsSegment()}
                        </ListSegmentContainer>
                    )}
                    {this.props.searchType !== 'notes' &&
                        this.props.searchTerms?.length > 0 &&
                        this.props.text?.length > 0 &&
                        this.state.searchTermMatches?.length > 0 && (
                            <ResultsMatchingTextToggleContainer
                                showAll={this.props.showAllResults}
                                id={
                                    'matching-text-container-' +
                                    this.props.index
                                }
                                maxHeight={this.maxMatchingTextContainerHeight}
                            >
                                <SearchResultsHighlights>
                                    {this.processPageText(this.props.text)}
                                </SearchResultsHighlights>
                                {this.renderToggleMatchesButton()}
                            </ResultsMatchingTextToggleContainer>
                        )}
                    <FooterBar
                        data-testid="page-result-footer"
                        $inPageMode={this.props.inPageMode}
                        $shouldShow={
                            (this.props.hoverState === 'main-content' ||
                                this.props.isInFocus) &&
                            !this.props.editTitleState
                        }
                        $inFocus={this.props.isInFocus}
                        $hasSpaces={this.displayLists.length > 0}
                        $hasProgress={this.state.readingProgress != null ||
                            this.state.youtubeResumeSeconds != null}
                    >
                        <ItemBoxBottom
                            creationInfo={{
                                createdWhen: this.props.displayTime,
                            }}
                            actions={this.calcFooterActions()}
                            spacesButton={this.renderSpacesButton()}
                            getRootElement={this.props.getRootElement}
                            inPageMode={this.props.inPageMode}
                        />
                    </FooterBar>
                    {this.props.totalAnnotationCount > 0 && (
                        <NoteCounter
                            onClick={(e) => {
                                if (e.altKey) {
                                    this.setState({
                                        tutorialId: 'annotatePages',
                                    })
                                } else {
                                    this.props.onNotesBtnClick(e)
                                }
                            }}
                        >
                            {this.props.totalAnnotationCount}
                        </NoteCounter>
                    )}
                    {this.renderSpacePicker()}
                    {this.renderTutorialBox()}
                    {this.renderPageCitationsDropdown()}
                    {this.renderCopyMatch()}
                </StyledPageResult>
            </ItemBox>
        )
    }
}

const ExtraButtonsActionBar = styled.div`
    display: flex;
    align-items: center;
    grid-gap: 5px;
    justify-content: center;
    animation: slideInFromRight 0.3s cubic-bezier(0.22, 0.68, 0.36, 1) forwards;

    @keyframes slideInFromRight {
        0% {
            transform: translateX(100%);
            opacity: 0;
        }
        60% {
            opacity: 0.3;
        }
        100% {
            transform: translateX(0);
            opacity: 1;
        }
    }
`

const BulkSelectButtonBox = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    user-select: none; // Prevent text selection
`

const StyledPageResult = styled.div`
    display: flex;
    flex-direction: column;
    position: relative;
    border-radius: 12px;

    background: ${(props) =>
        props.theme.variant === 'dark'
            ? props.theme.colors.greyScale1
            : props.theme.colors.greyScale3};

    ${(props) =>
        props.theme.variant === 'light' &&
        css`
            box-shadow: ${props.theme.borderStyles
                .boxShadowHoverElementsLighter};
            border: 1px solid ${props.theme.colors.greyScale2};
        `};
`

const PageContentBox = styled.div<{ hasSpaces: boolean }>`
    display: flex;
    flex-direction: column;
    cursor: pointer;
    text-decoration: none;
    border-radius: 10px;
    position: relative;
`

const PageActionBox = styled.div<{
    inPageMode: boolean
}>`
    display: flex;
    justify-content: space-between;
    grid-gap: 5px;
    padding: 5px;
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 999;
    background: ${(props) => props.theme.colors.black}95;
    backdrop-filter: blur(5px);
    border-radius: 8px;
    align-items: center;

    ${(props) =>
        props.inPageMode &&
        css`
            background: ${(props) => props.theme.colors.black};
            backdrop-filter: none;
        `}
`

const NotesCounterContainer = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    width: fill-available;
    position: relative;
`

const NotesCounterTitle = styled.span`
    display: flex;
    align-items: center;
    justify-content: center;
    grid-gap: 5px;
`

const CopyMatchLine = styled.button`
    align-self: flex-start;
    margin: 0 0 8px 15px;
    padding: 0;
    border: none;
    background: none;
    cursor: pointer;
    font-size: 12px;
    color: ${(props) => props.theme.colors.prime1};
`

const NoteCounter = styled.span`
    color: ${(props) => props.theme.colors.black};
    background: ${(props) => props.theme.colors.headerGradient};

    font-weight: 400;
    font-size: 12px;
    margin-left: 5px;
    border-radius: 30px;
    padding: 2px 10px;
    text-align: center;
    position: absolute;
    right: 10px;
    bottom: 10px;
    cursor: pointer;
    z-index: 9999991; // to be above the footerbar
`

const SearchResultsHighlights = styled.div`
    margin: 10px 0;

    font-size: 14px;
    line-height: 26px;
    color: ${(props) => props.theme.colors.greyScale5};
    width: fill-available;
    padding: 0 20px;

    .matchingQueryTerm {
        color: ${(props) => props.theme.colors.prime1};
    }
`

const HighlightedTerm = styled.span`
    background: ${(props) => props.theme.colors.prime1};
    color: ${(props) => props.theme.colors.black};
    padding: 2px 5px;
    line-height: 21px;
    border-radius: 3px;
`
const ResultTextString = styled.span`
    font-size: 14px;
    line-height: 26px;
`

const ResultTextStringSepararator = styled.span`
    font-size: 14px;
    line-height: 26px;
    color: ${(props) => props.theme.colors.greyScale5};
    background: ${(props) => props.theme.colors.greyScale3};
    padding: 2px 5px;
    border-radius: 3px;
    margin: 0 5px;
`

const MatchingTextViewToggle = styled.div<{ showAll: boolean }>`
    position: sticky;
    padding: 10px 15px;
    bottom: 10px;
    box-sizing: border-box;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: ${(props) => props.theme.colors.greyScale1}95;
    backdrop-filter: blur(5px);
    color: ${(props) => props.theme.colors.greyScale7};
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    font-size: 14px;
    cursor: pointer;
    opacity: 0.6;

    transition: all 0.3s ease-in-out;

    &:hover {
        backdrop-filter: blur(10px);
    }

    ${(props) =>
        props.showAll &&
        css`
            right: 10px;
            bottom: 10px;
        `}
`

const ResultsMatchingTextToggleContainer = styled.div<{
    showAll: boolean
    maxHeight: number
}>`
    display: flex;
    flex-direction: column;
    border-radius: 0 0 8px 8px;
    align-items: center;
    justify-content: flex-start;
    overflow: hidden;
    max-height: 150px;
    max-height: ${(props) => props.maxHeight}px;
    position: relative;
    padding: 10px 0px;
    border-top: 1px solid ${(props) => props.theme.colors.greyScale2};

    &::-webkit-scrollbar {
        display: none;
    }

    scrollbar-width: none;

    ${(props) =>
        props.showAll &&
        css`
            max-height: 250px;
            overflow: scroll;
        `}

    &:hover ${MatchingTextViewToggle} {
        opacity: 1;
    }
`

const TooltipContentBox = styled.div`
    display: flex;
    flex-direction: column;
    grid-gap: 5px;

    * strong {
        margin-right: 5px;
    }
`
const TooltipContent = styled.div`
    display: flex;
    align-items: center;
    grid-gap: 10px;
    flex-direction: row;
    justify-content: center;
`

const ListSegmentContainer = styled.div`
    margin-bottom: 15px;
`
