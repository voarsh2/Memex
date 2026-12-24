import React from 'react'
import Logic from './logic'
import { AIChatEvent, AIChatDependencies, AIChatState } from './types'
import styled, { css } from 'styled-components'
import AIEditor, { MemexAIqueryInstance } from './editor'
import LoadingIndicator from '../common-ui/components/loading-indicator'
import throttle from 'lodash/throttle'
import { UIElement } from 'ui-logic-react/ts'
import { TooltipBox } from '../common-ui/components/tooltip-box'
import Icon from '../common-ui/components/icon'
import { PrimaryAction } from '../common-ui/components/PrimaryAction'
import { PopoutBox } from '../common-ui/components/popout-box'
import { AImodels } from '../summarization/types'
import { isUrlYTVideo } from '../utils/youtube-url'
import getYoutubeVideoDuration from '../common-ui/utils/youtube-video-duration'
import { sleepPromise } from '../common-ui/utils/promises'
import { AIActionAllowed } from '../subscriptions/storage'
import { convertLinksInAIResponse } from './utils'

export default class AIChatComponent extends UIElement<
    AIChatDependencies,
    AIChatState,
    AIChatEvent
> {
    chatHistoryRef: React.RefObject<HTMLDivElement>
    AutoScrollHiddenElementRef: React.RefObject<HTMLDivElement>
    modelSelectorButtonRef: React.RefObject<HTMLDivElement>
    showAddContextModalButtonRef: React.RefObject<HTMLDivElement>
    aiChatContainerRef: React.RefObject<HTMLDivElement>
    models: {
        title: string
        subTitle: JSX.Element
        power: number
        id: AImodels
        onClick: () => void
        rightSideComponent?: JSX.Element
    }[]

    private sidebarEvents: any
    private messageEditor: MemexAIqueryInstance[]
    private chatBoxEditor: MemexAIqueryInstance

    constructor(props: AIChatDependencies) {
        super(props, { logic: new Logic(props) })
        this.chatHistoryRef = React.createRef()
        this.messageEditor = [] // Initialize as an empty array
        this.AutoScrollHiddenElementRef = React.createRef()
        this.modelSelectorButtonRef = React.createRef()
        this.showAddContextModalButtonRef = React.createRef()
        this.aiChatContainerRef = React.createRef()
    }

    autoScrollEnabled = true

    async componentDidMount(): Promise<void> {
        super.componentDidMount()
        // Add this line
        this.processEvent('checkSubscriptionStatus', null)
        //

        const models = this.getModelsConfig(this.props)

        this.models = models

        this.sidebarEvents = this.props.sidebarEvents
        if (this.sidebarEvents) {
            this.sidebarEvents.on(
                'addSelectedTextToAIquery',
                async (
                    text: string,
                    prompt: string,
                    instaExecutePrompt?: boolean,
                ) => {
                    let executed = null
                    while (executed == null) {
                        try {
                            executed =
                                await this.chatBoxEditor.addSelectedTextToEditor(
                                    text,
                                    prompt,
                                    instaExecutePrompt,
                                ) // Await the promise
                        } catch (e) {}
                        await sleepPromise(10)
                    }
                    if (executed) {
                        return true
                    }
                },
            )
            this.sidebarEvents.on(
                'addMediaRangeToEditor',
                async (
                    from: number,
                    to: number,
                    prompt: string,
                    instaExecutePrompt: boolean,
                ) => {
                    let executed = false
                    while (!executed) {
                        try {
                            executed =
                                await this.chatBoxEditor.addMediaRangeToEditor(
                                    from,
                                    to,
                                    prompt,
                                    instaExecutePrompt,
                                )
                        } catch (e) {}
                        await sleepPromise(10)
                    }
                    if (executed) {
                        return true
                    }
                },
            )
            this.sidebarEvents.on('addTextToEditor', async (text: string) => {
                let executed = false
                while (!executed) {
                    try {
                        executed =
                            await this.chatBoxEditor.addTextToEditor(text)
                    } catch (e) {}
                    await new Promise((resolve) => setTimeout(resolve, 10))
                }
            })
            this.sidebarEvents.on(
                'addImageToChat',
                async ({ imageData }, callback) => {
                    let executed = false
                    while (!executed) {
                        await sleepPromise(10)
                        executed =
                            await this.chatBoxEditor.addImageToEditor(imageData)
                        if (!executed) {
                            callback(false)
                        }
                    }
                    if (executed) {
                        callback(true)
                    }
                },
            )
            this.sidebarEvents.on(
                'addPageUrlToEditor',
                async (
                    url: string,
                    prompt?: string,
                    instaExecutePrompt?: boolean,
                ) => {
                    let executed = false
                    while (!executed) {
                        try {
                            if (isUrlYTVideo(url)) {
                                let videoDuration = Math.floor(
                                    await getYoutubeVideoDuration(document),
                                )
                                if (isNaN(videoDuration)) {
                                    executed =
                                        await this.addPageToEditorContext(
                                            url,
                                            prompt,
                                            instaExecutePrompt,
                                        )
                                } else {
                                    executed =
                                        await this.chatBoxEditor.addMediaRangeToEditor(
                                            0,
                                            videoDuration,
                                            prompt,
                                            instaExecutePrompt,
                                        )
                                }
                            } else {
                                executed = await this.addPageToEditorContext(
                                    url,
                                    prompt,
                                    instaExecutePrompt,
                                )
                            }
                        } catch (e) {}
                        await sleepPromise(10)
                    }
                    if (executed) {
                        return true
                    }
                },
            )

            document.addEventListener(
                'selectionchange',
                this.handleTextSelection,
            )
        }
    }

    private lastAIResponseUpdateTime: number = Date.now()
    private responseUpdateTimer: any

    componentDidUpdate(prevProps) {
        if (
            prevProps.aiChatStateExternal.selectedModel !=
            this.props.aiChatStateExternal.selectedModel
        ) {
            this.processEvent(
                'updateAIModel',
                this.props.aiChatStateExternal.selectedModel,
            )
        }

        const currentTime = Date.now()
        if (prevProps.currentAIResponse != this.props.currentAIResponse) {
            if (this.state.showLastActionBar) {
                this.processEvent('showLastActionBar', false)
            }
            this.processEvent('updateCurrentAIResponse', {
                currentAIresponse: this.props.currentAIResponse,
            })
            this.scrollToBottom()

            this.lastAIResponseUpdateTime = Date.now()

            if (this.responseUpdateTimer) {
                clearTimeout(this.responseUpdateTimer)
            }

            this.responseUpdateTimer = setTimeout(() => {
                this.processEvent('showLastActionBar', true)
                this.responseUpdateTimer = null
            }, 500)
        }

        if (
            prevProps.aiChatStateExternal.loadState !== 'running' &&
            this.props.aiChatStateExternal.loadState === 'running'
        ) {
            this.scrollToBottom()
            this.autoScrollEnabled = true
            this.chatHistoryRef.current?.addEventListener(
                'scroll',
                this.handleScroll,
            )
        }
        if (this.props.isKeyValid !== prevProps.isKeyValid) {
            if (this.props.isKeyValid === true) {
                this.setState({ checkKeyValidLoadState: 'success' })
            } else if (this.props.isKeyValid === false) {
                this.setState({ checkKeyValidLoadState: 'error' })
            }
            this.processEvent('setHasKey', this.props.isKeyValid)
            if (this.props.isKeyValid == null) {
                this.setState({ hasKey: false })
            }
        }
        if (prevProps.hasKey !== this.props.hasKey) {
            this.processEvent('setHasKey', this.props.hasKey)
        }
    }

    async componentWillUnmount(): Promise<void> {
        await super.componentWillUnmount()
        if (this.sidebarEvents) {
            this.sidebarEvents.removeAllListeners('addSelectedTextToAIquery')
        }
        document.removeEventListener(
            'selectionchange',
            this.handleTextSelection,
        )
    }

    private handleTextSelection = () => {
        const selectedText = window.getSelection()?.toString() ?? null
        this.processEvent('updateSelectedText', { selectedText })
    }

    /// Editor functions
    async addPageToEditorContext(
        url: string,
        prompt?: string,
        instaExecutePrompt?: boolean,
    ) {
        let executed = false
        while (!executed) {
            try {
                executed = await this.chatBoxEditor.addPageUrlToEditor(
                    url,
                    prompt,
                    instaExecutePrompt,
                )
            } catch (e) {}
            await new Promise((resolve) => setTimeout(resolve, 10))
        }
        return executed
    }

    async sendOffUserPromptInEditor() {
        this.scrollToBottom()
        await this.chatBoxEditor.sendOffUserPromptFromOutside()
    }

    //// ADD CONTEXT MODAL BUTTON

    renderAddContextModal() {
        const models = [
            {
                title: 'Current Page',
                subTitle:
                    'Click to add full text and title of current page/video',
                action: () => this.addPageToEditorContext(window.location.href),
            },
            {
                title: 'Add text selections',
                subTitle: 'Just highlight some text and click "Ask"',
            },
            {
                title: 'Images',
                subTitle:
                    'Drag & drop or paste images from the document or local filesystem',
            },
            {
                title: 'Video Section',
                subTitle:
                    'Adjust the bar under each Youtube video and click "summarize"',
            },
        ]

        return (
            <PopoutBox
                closeComponent={() => {
                    this.processEvent('toggleShowAddContextModal', null)
                }}
                targetElementRef={this.showAddContextModalButtonRef.current}
                placement="bottom-end"
                getPortalRoot={this.props.getRootElement}
            >
                <ModelSelectionContainer>
                    {models.map((model) => (
                        <ModelContainer
                            key={model.title}
                            onClick={async () => {
                                if (model.action) {
                                    await model.action()
                                }
                                this.processEvent(
                                    'toggleShowAddContextModal',
                                    null,
                                )
                            }}
                        >
                            <ModelLeftSide>
                                <ModelSelectionTitleBox>
                                    <ModelTitle>{model.title}</ModelTitle>
                                </ModelSelectionTitleBox>
                                <ModelSubTitle>{model.subTitle}</ModelSubTitle>
                            </ModelLeftSide>
                            <ModelRightSide></ModelRightSide>
                        </ModelContainer>
                    ))}
                </ModelSelectionContainer>
            </PopoutBox>
        )
    }

    //// Model Selection Modal

    getModelsConfig = (props) => [
        {
            title: 'GPT-4o Mini',
            subTitle: (
                <AImodelSubTitle>
                    300 pages, text & images, <br />
                    34x cheaper than GPT-4 and almost as good'
                </AImodelSubTitle>
            ),
            power: 2,
            id: 'gpt-4o-mini' as AImodels,
            onClick: () => {
                props.setAIModel('gpt-4o-mini')
                this.processEvent('toggleModelSelector', null)
            },
        },
        {
            title: 'Claude 3 Haiku',
            subTitle: (
                <AImodelSubTitle>
                    500 pages, text & images, <br />
                    10x cheaper than GPT-4o'
                </AImodelSubTitle>
            ),
            power: 1,
            id: 'claude-3-haiku' as AImodels,
            rightSideComponent: <></>,
            onClick: () => {
                props.setAIModel('claude-3-haiku')
                this.processEvent('toggleModelSelector', null)
            },
        },
        {
            title: 'GPT-4o',
            subTitle: (
                <AImodelSubTitle>
                    Most powerful. 300 pages, text & images
                    <br />
                    Needs own key & subscription.
                </AImodelSubTitle>
            ),
            power: 3,
            id: 'gpt-4o' as AImodels,
            onClick: () => this.processEvent('selectGPT4', null),
        },
    ]

    renderModelSelectionModal = (modelSelectorButtonRef) => {
        const models = this.getModelsConfig(this.props)

        return (
            <PopoutBox
                getPortalRoot={this.props.getRootElement}
                closeComponent={() => {
                    this.processEvent('toggleModelSelector', null)
                }}
                targetElementRef={this.modelSelectorButtonRef.current}
                placement="bottom-start"
                offsetX={10}
                width={'fit-content'}
            >
                <ModelSelectionContainer>
                    {this.state.promptAddingKey ? (
                        <AddKeyNotifContainer>
                            Add your API key to use this model
                        </AddKeyNotifContainer>
                    ) : (
                        <>
                            {models.map((model) => (
                                <ModelContainer
                                    key={model.id}
                                    onClick={() => {
                                        model.onClick()
                                    }}
                                    selected={
                                        this.state.selectedModel === model.id
                                    }
                                >
                                    <ModelLeftSide>
                                        <ModelSelectionTitleBox>
                                            <ModelTitle>
                                                {model.title}
                                            </ModelTitle>
                                            <ModelPowerBox>
                                                {Array.from(
                                                    { length: model.power },
                                                    (_, i) => (
                                                        <Icon
                                                            key={i}
                                                            filePath="feed"
                                                            heightAndWidth="14px"
                                                            color="prime1"
                                                            hoverOff
                                                        />
                                                    ),
                                                )}
                                            </ModelPowerBox>
                                        </ModelSelectionTitleBox>
                                        <ModelSubTitle>
                                            {model.subTitle}
                                        </ModelSubTitle>
                                    </ModelLeftSide>
                                </ModelContainer>
                            ))}
                        </>
                    )}
                </ModelSelectionContainer>
                <AIKeyContainer>{this.props.renderAIKeyEntry()}</AIKeyContainer>
            </PopoutBox>
        )
    }

    daysUntilNextMonth() {
        const currentDate: any = new Date()

        let nextMonth: any = currentDate.getMonth() + 1
        let nextYear: any = currentDate.getFullYear()
        if (nextMonth === 12) {
            nextMonth = 0
            nextYear += 1
        }

        const nextMonthFirstDay: any = new Date(nextYear, nextMonth, 1)

        const differenceInMilliseconds: any = nextMonthFirstDay - currentDate

        const differenceInDays =
            differenceInMilliseconds / (24 * 60 * 60 * 1000)

        return Math.ceil(differenceInDays)
    }

    daysRemainingToComplete30() {
        const MILLISECONDS_IN_A_DAY = 24 * 60 * 60 * 1000

        const currentDate = Date.now()

        const elapsedMilliseconds = currentDate - this.props.signupDate

        const elapsedDays = Math.floor(
            elapsedMilliseconds / MILLISECONDS_IN_A_DAY,
        )

        const remainingDays = 30 - elapsedDays

        return remainingDays
    }

    /// Handle Scroll  behaviour

    private lastScrollTop: number = 0

    handleScroll = () => {
        const scrollContainer = this.chatHistoryRef.current
        if (!scrollContainer) return

        const currentScrollTop = scrollContainer.scrollTop
        const scrollDirection =
            currentScrollTop > this.lastScrollTop ? 'down' : 'up'
        this.lastScrollTop = currentScrollTop

        if (scrollDirection === 'up') {
            this.autoScrollEnabled = false
            this.chatHistoryRef.current?.removeEventListener(
                'scroll',
                this.handleScroll,
            )
        }
    }

    scrollToBottom = throttle(() => {
        if (this.autoScrollEnabled) {
            this.aiChatContainerRef.current?.scrollTo({
                top: this.aiChatContainerRef.current?.scrollHeight,
                behavior: 'smooth',
            })
        }
    }, 200)

    //// Bulk selection and actions
    private renderBulkSelectBtn(id: number | string): JSX.Element {
        return (
            <TooltipBox
                placement="bottom"
                getPortalRoot={this.props.getRootElement}
                fullWidthTarget
            >
                <PrimaryAction
                    onClick={(event: React.MouseEvent<HTMLInputElement>) => {
                        this.processEvent('bulkSelectItem', {
                            selected: id,
                        })
                        event.preventDefault()
                        event.stopPropagation()
                    }}
                    type={
                        this.state.bulkSelectedIDs?.includes(id)
                            ? 'forth'
                            : 'menuBar'
                    }
                    active={this.state.bulkSelectedIDs?.includes(id)}
                    width={'100%'}
                    fullWidth
                    size={'small'}
                    label={
                        this.state.bulkSelectedIDs?.includes(id)
                            ? 'Deselect'
                            : 'Select'
                    }
                    icon={
                        this.state.bulkSelectedIDs?.includes(id)
                            ? 'removeX'
                            : 'check'
                    }
                />
            </TooltipBox>
        )
    }
    private renderSingleAddtoNote(text: string): JSX.Element {
        return (
            <TooltipBox
                placement="bottom-end"
                getPortalRoot={this.props.getRootElement}
                tooltipText={'Add new note from this message'}
                fullWidthTarget
            >
                <PrimaryAction
                    onClick={() =>
                        this.processEvent('singleSaveAsNewNote', {
                            text: text,
                        })
                    }
                    type={'menuBar'}
                    fullWidth
                    size={'small'}
                    label={'Add as new note'}
                    icon={'commentAdd'}
                />
            </TooltipBox>
        )
    }

    private renderExecutePromptUpdateButton(
        editor: MemexAIqueryInstance,
        index: number,
    ): JSX.Element {
        const handleClick = async () => {
            const isQueryAllowed = await AIActionAllowed(
                this.props.browserAPIs,
                this.props.analyticsBG,
                this.props.hasKey,
                this.state.selectedModel,
            )

            if (!isQueryAllowed) {
                this.props.sidebarEvents.emit('showPowerUpModal', {
                    limitReachedNotif: 'AI',
                })
                return false
            } else {
                editor.sendOffUserPromptFromOutside()
                await this.processEvent(
                    'showExecuteButtonOnUpdatedMessage',
                    null,
                )
                return true
            }
        }

        return (
            <TooltipBox
                placement="bottom-end"
                getPortalRoot={this.props.getRootElement}
                tooltipText={
                    <span>
                        Re-run prompt <br /> with updated message
                    </span>
                }
                fullWidthTarget
            >
                <PrimaryAction
                    onClick={handleClick}
                    type={'tertiary'}
                    fullWidth
                    size={'small'}
                    label={'Rerun Prompt'}
                    icon={'stars'}
                    fontColor="prime1"
                />
            </TooltipBox>
        )
    }

    private confirmCopy: { [key: string]: boolean } = {}

    private renderCopytoClipboard(text: string): JSX.Element {
        const key = text

        const handleClick = async () => {
            await this.processEvent('copyToClipboard', { text: text })
            this.confirmCopy[key] = true
            this.forceUpdate()

            setTimeout(() => {
                this.confirmCopy[key] = false
                this.forceUpdate()
            }, 3000)
        }

        return (
            <TooltipBox
                placement="bottom-end"
                getPortalRoot={this.props.getRootElement}
                tooltipText={
                    this.confirmCopy[key] ? 'Copied!' : 'Copy to clipboard'
                }
                fullWidthTarget
            >
                <PrimaryAction
                    onClick={handleClick}
                    type={'menuBar'}
                    fullWidth
                    size={'small'}
                    label={this.confirmCopy[key] ? 'Copied' : 'Copy'}
                    icon={this.confirmCopy[key] ? 'check' : 'commentAdd'}
                />
            </TooltipBox>
        )
    }
    //// Main render functions

    renderChatHistory = () => {
        return (
            <ChatLogContainer>
                {this.state.chatHistory?.map((item, index) => {
                    return (
                        <ChatLogItem role={item.role} key={index}>
                            <ChatLogItemUser>
                                {item.role === 'user' ? 'You' : 'AI'}
                            </ChatLogItemUser>
                            <ChatLogItemText>
                                <AIEditor
                                    getRootElement={this.props.getRootElement}
                                    imageSupport={this.props.imageSupport}
                                    editorContent={
                                        item.message.originalFullMessage
                                    }
                                    setEditorInstanceRef={(editor) =>
                                        (this.messageEditor[index] = editor)
                                    }
                                    readOnly={
                                        item.role === 'assistant' ? true : false
                                    }
                                    getYoutubePlayer={
                                        this.props.getYoutubePlayer
                                    }
                                    openImageInPreview={
                                        this.props.openImageInPreview
                                    }
                                    sendOffUserPrompt={async (
                                        updatedEditorContent: string,
                                    ) => {
                                        const isQueryAllowed =
                                            await AIActionAllowed(
                                                this.props.browserAPIs,
                                                this.props.analyticsBG,
                                                this.props.hasKey,
                                                this.state.selectedModel,
                                            )

                                        if (!isQueryAllowed) {
                                            this.props.sidebarEvents.emit(
                                                'showPowerUpModal',
                                                {
                                                    limitReachedNotif: 'AI',
                                                },
                                            )
                                            return false
                                        } else {
                                            this.processEvent(
                                                'sendOffUserPrompt',
                                                {
                                                    editorInstanceId: index,
                                                    updateEditorContent:
                                                        updatedEditorContent,
                                                },
                                            )

                                            return true
                                        }
                                    }}
                                />
                            </ChatLogItemText>
                            <ActionBox>
                                <AddSingleResponseToNote>
                                    {this.renderSingleAddtoNote(
                                        item.message.originalFullMessage,
                                    )}
                                </AddSingleResponseToNote>
                                <AddSingleResponseToNote>
                                    {this.renderCopytoClipboard(
                                        item.message.originalFullMessage,
                                    )}
                                </AddSingleResponseToNote>
                                {item.role === 'user' ? (
                                    <AddSingleResponseToNote>
                                        {this.renderExecutePromptUpdateButton(
                                            this.messageEditor[index],
                                            index,
                                        )}
                                    </AddSingleResponseToNote>
                                ) : (
                                    <BulkSelectButtonContainer
                                        isSelected={this.state.bulkSelectedIDs?.includes(
                                            index,
                                        )}
                                    >
                                        {this.renderBulkSelectBtn(index)}
                                    </BulkSelectButtonContainer>
                                )}
                            </ActionBox>
                        </ChatLogItem>
                    )
                })}

                {this.props.currentAIResponse.length > 0 &&
                    this.props.aiChatStateExternal.loadState === 'success' && (
                        <ChatLogItem>
                            <ChatLogItemUser>AI</ChatLogItemUser>
                            <ChatLogItemText>
                                <AIEditor
                                    getRootElement={this.props.getRootElement}
                                    imageSupport={this.props.imageSupport}
                                    editorContent={convertLinksInAIResponse(
                                        this.props.currentAIResponse,
                                        true,
                                    )}
                                    setEditorInstanceRef={(editor) =>
                                        (this.messageEditor['currentResponse'] =
                                            editor)
                                    }
                                    readOnly={true}
                                    getYoutubePlayer={
                                        this.props.getYoutubePlayer
                                    }
                                    openImageInPreview={
                                        this.props.openImageInPreview
                                    }
                                />
                            </ChatLogItemText>
                            {this.state.showLastActionBar ? (
                                <ActionBox animate>
                                    <AddSingleResponseToNote>
                                        {this.renderSingleAddtoNote(
                                            this.props.currentAIResponse,
                                        )}
                                    </AddSingleResponseToNote>
                                    <AddSingleResponseToNote>
                                        {this.renderCopytoClipboard(
                                            this.props.currentAIResponse,
                                        )}
                                    </AddSingleResponseToNote>
                                    <BulkSelectButtonContainer
                                        isSelected={this.state.bulkSelectedIDs?.includes(
                                            'lastMessage',
                                        )}
                                    >
                                        {this.renderBulkSelectBtn(
                                            'lastMessage',
                                        )}
                                    </BulkSelectButtonContainer>
                                </ActionBox>
                            ) : null}
                        </ChatLogItem>
                    )}
                {this.props.aiChatStateExternal.loadState === 'running' &&
                    this.state.AIpowerupStatus !== 'needsUpgrade' && (
                        <LoadingBox>
                            <LoadingIndicator size={24} />
                        </LoadingBox>
                    )}
            </ChatLogContainer>
        )
    }

    render() {
        const moveToBottom =
            (this.props.aiChatStateExternal.chatHistory?.length > 0 ||
                this.props.aiChatStateExternal.loadState === 'running') &&
            this.state.AIpowerupStatus !== 'needsUpgrade'

        return (
            <AIChatContainer
                id="ai-chat-container"
                moveToBottom={moveToBottom}
                ref={this.aiChatContainerRef}
            >
                {this.props.aiChatStateExternal.chatHistory?.length > 0 && (
                    <ChatHistoryContainer
                        isVisible={
                            this.props.aiChatStateExternal.chatHistory?.length >
                            0
                        }
                        ref={this.chatHistoryRef}
                    >
                        {this.renderChatHistory()}
                    </ChatHistoryContainer>
                )}
                <AIChatBox moveToBottom={moveToBottom}>
                    <AIQueryContainer moveToBottom={moveToBottom}>
                        <ChatEditorContainer>
                            {(this.state.bulkSelectedIDs?.length > 0 ||
                                this.state.selectedText?.length > 0) &&
                                this.state.chatHistory?.length > 0 && (
                                    <AddNewNoteContainer>
                                        <PrimaryAction
                                            icon="commentAdd"
                                            fullWidth
                                            onMouseDown={() => {
                                                this.processEvent(
                                                    'bulkSaveAsNewNote',
                                                    {
                                                        selectedText:
                                                            this.state
                                                                .selectedText,
                                                    },
                                                )
                                            }}
                                            label="New note from selected"
                                            size="small"
                                            type="glass"
                                            fontColor="greyScale7"
                                            height="34px"
                                        />
                                    </AddNewNoteContainer>
                                )}
                        </ChatEditorContainer>
                        <AIEditor
                            getRootElement={this.props.getRootElement}
                            imageSupport={this.props.imageSupport}
                            updatePromptState={(editorHTML: string) => {
                                this.processEvent(
                                    'updateEditorStateForMessage',
                                    {
                                        editorHTML: editorHTML,
                                    },
                                )
                            }}
                            setEditorInstanceRef={(editor) =>
                                (this.chatBoxEditor = editor)
                            }
                            activeEditor={true}
                            placeholder="Type a prompt"
                            sendOffUserPrompt={async () => {
                                const isQueryAllowed = await AIActionAllowed(
                                    this.props.browserAPIs,
                                    this.props.analyticsBG,
                                    this.props.hasKey,
                                    this.state.selectedModel,
                                )

                                if (!isQueryAllowed) {
                                    this.props.sidebarEvents.emit(
                                        'showPowerUpModal',
                                        {
                                            limitReachedNotif: 'AI',
                                        },
                                    )
                                    return false
                                } else {
                                    this.processEvent('sendOffUserPrompt', {
                                        editorInstanceId: null,
                                    })
                                    this.chatBoxEditor.resetState()
                                    const aiChatContainer =
                                        document.getElementById(
                                            'ai-chat-container',
                                        )
                                    if (aiChatContainer) {
                                        aiChatContainer.scrollBy({
                                            top: aiChatContainer.scrollHeight,
                                            behavior: 'smooth',
                                        })
                                    }
                                    return true
                                }
                            }}
                            editorContent={
                                this.props.aiChatStateExternal.editorContent
                            }
                            moveToBottom={moveToBottom}
                            getYoutubePlayer={this.props.getYoutubePlayer}
                            omitLocalFetch={this.props.omitLocalContentFeature}
                            setLocalFetchSetting={() => {
                                this.processEvent(
                                    'toggleLocalFetchSetting',
                                    null,
                                )
                            }}
                            isLocalFetchEnabled={this.state.isLocalFetchEnabled}
                            openImageInPreview={this.props.openImageInPreview}
                        />
                        <ActionBar>
                            <LeftActionBar>
                                <PrimaryAction
                                    type="tertiary"
                                    label={'Add Context'}
                                    innerRef={this.showAddContextModalButtonRef}
                                    size="small"
                                    icon="plus"
                                    onClick={() =>
                                        this.processEvent(
                                            'toggleShowAddContextModal',
                                            null,
                                        )
                                    }
                                    fontSize="11px"
                                />
                                <PrimaryAction
                                    type="naked"
                                    label={
                                        <span>
                                            {
                                                this.models?.find((model) => {
                                                    return (
                                                        model.id ===
                                                        this.state.selectedModel
                                                    )
                                                })?.title
                                            }
                                        </span>
                                    }
                                    innerRef={this.modelSelectorButtonRef}
                                    size="small"
                                    icon="arrowDown"
                                    onClick={() =>
                                        this.processEvent(
                                            'toggleModelSelector',
                                            null,
                                        )
                                    }
                                    fontSize="11px"
                                />
                            </LeftActionBar>
                            <RightActionBar>
                                <PrimaryAction
                                    type="naked"
                                    iconPosition="left"
                                    label={'Clear'}
                                    size="small"
                                    icon="removeX"
                                    onClick={async () => {
                                        this.processEvent(
                                            'clearChatHistory',
                                            null,
                                        )
                                        await this.chatBoxEditor.focus()
                                    }}
                                    fontSize="11px"
                                />
                                <PrimaryAction
                                    type="primary"
                                    iconPosition="left"
                                    label={'Chat'}
                                    size="small"
                                    icon="enter"
                                    onClick={() =>
                                        this.sendOffUserPromptInEditor()
                                    }
                                    fontSize="11px"
                                />
                            </RightActionBar>
                        </ActionBar>
                        {this.state.modelSelectorOpen &&
                            this.renderModelSelectionModal(
                                this.modelSelectorButtonRef,
                            )}
                        {this.state.showAddContextModal &&
                            this.renderAddContextModal()}
                    </AIQueryContainer>
                </AIChatBox>
                {this.props.aiChatStateExternal.chatHistory?.length === 0 && (
                    <PromptTemplateContainer>
                        {this.props.renderPromptTemplates()}
                    </PromptTemplateContainer>
                )}
            </AIChatContainer>
        )
    }
}

///// STYLES

const AIChatBox = styled.div<{ moveToBottom: boolean }>`
    display: flex;
    padding: 2px 10px 10px 10px;
    z-index: 1000;
    width: 100%;
    box-sizing: border-box;
    background: ${(props) => props.theme.colors.black0};

    ${(props) =>
        props.moveToBottom &&
        css`
            bottom: 0;
            position: fixed;
        `}
`

const AIQueryContainer = styled.div<{ moveToBottom: boolean }>`
    display: flex;
    flex-direction: column;
    width: fill-available;
    width: -moz-available;
    height: fit-content;
    border-radius: 8px;
    background: ${(props) => props.theme.colors.greyScale2};

    &:focus-within {
        outline: 1px solid ${(props) => props.theme.colors.greyScale3};
    }
`

const ChatHistoryContainer = styled.div<{
    isVisible: boolean
}>`
    width: fill-available;
    z-index: 10;
    margin-top: 20px;
    padding-bottom: 150px;
`

const AIChatContainer = styled.div<{
    moveToBottom: boolean
}>`
    width: 100%;
    display: flex;
    flex-direction: column;
    height: fill-available;
    flex: 1;
    position: relative;
    height: fit-content;
    overflow: scroll;

    &::-webkit-scrollbar {
        display: none;
    }
    scrollbar-width: none;
`
const ChatEditorContainer = styled.div`
    display: flex;
    flex-direction: column;
    width: fill-available;
`

const ChatLogContainer = styled.div`
    display: flex;
    flex-direction: column;
    width: fill-available;
    width: -moz-available;
    height: fit-content;
`

const ActionBox = styled.div<{
    animate?: boolean
}>`
    display: flex;
    align-items: center;
    justify-content: flex-end;
    width: 100%;
    box-sizing: border-box;
    height: 28px;
    top: 10px;
    grid-gap: 10px;
    opacity: ${(props) => (props.animate ? 0 : 1)};
    animation: ${(props) =>
        props.animate ? 'fadeIn 200ms ease-in-out forwards' : null};
    animation-delay: 200ms;

    @keyframes fadeIn {
        from {
            margin-top: 10px;
            opacity: 0;
        }
        to {
            margin-top: 0px;
            opacity: 1;
        }
    }
`

const AddSingleResponseToNote = styled.div`
    display: flex;
    width: 100%;
    justify-content: center;
`
const BulkSelectButtonContainer = styled.div<{
    isSelected: boolean
}>`
    display: flex;
    width: 100%;
    justify-content: center;
`

const ChatLogItem = styled.div`
    display: flex;
    flex-direction: column;
    width: fill-available;
    width: -moz-available;
    padding: 15px 10px 10px 10px;
    height: fit-content;
    border-bottom: 1px solid ${(props) => props.theme.colors.greyScale3};
    position: relative;
    ${(props) =>
        props.role === 'user' &&
        css`
            background-color: ${(props) => props.theme.colors.greyScale2};
        `}

    &:last-child {
        border-bottom: none;
    }
`

const ChatLogItemUser = styled.div`
    display: flex;
    flex-direction: row;
    grid-gap: 10px;
    align-items: center;
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 14px;
    margin-left: 10px;
`

const ChatLogItemText = styled.div`
    display: flex;
    flex-direction: column;
    grid-gap: 10px;
    align-items: center;
    color: ${(props) => props.theme.colors.greyScale7};
    font-size: 14px;
`

const LoadingBox = styled.div`
    width: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    height: 100px;
`

const BulkSelectButtonBox = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
`
const AddNewNoteContainer = styled.div`
    position: relative;
    width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    grid-gap: 3px;
    padding: 10px 10px 0 10px;
    background-color: ${(props) => props.theme.colors.greyScale1}98;
    backdrop-filter: blur(10px);
    opacity: 0;
    animation: slideInAndFade 300ms ease-in-out forwards;

    @keyframes slideInAndFade {
        from {
            transform: translateY(100%);
            opacity: 0;
        }
        to {
            transform: translateY(0);
            opacity: 1;
        }
    }
`

const ActionBar = styled.div`
    width: 100%;
    box-sizing: border-box;
    padding: 10px 5px;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    height: 30px;
    margin-bottom: 2px;
`
const LeftActionBar = styled.div`
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    grid-gap: 3px;
`
const RightActionBar = styled.div`
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-end;
    grid-gap: 2px;
`

const AddKeyNotifContainer = styled.div`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: ${(props) => props.theme.colors.greyScale5};
    padding: 15px;
    font-size: 14px;
`

const ModelSelectionContainer = styled.div`
    padding: 10px;
    width: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    grid-gap: 5px;
`
const ModelContainer = styled.div<{
    selected?: boolean
    disabled?: boolean
}>`
    display: flex;
    grid-gap: 15px;
    justify-content: space-between;
    align-items: center;
    border-radius: 8px;
    padding: 5px 10px 5px 10px;
    min-width: 300px;
    width: 100%;
    box-sizing: border-box;

    &:hover {
        background-color: ${(props) => props.theme.colors.greyScale2};
        cursor: pointer;
    }

    ${(props) =>
        props.selected &&
        css`
            background-color: ${(props) => props.theme.colors.greyScale2}85;
        `}

    ${(props) =>
        props.disabled &&
        css`
            &:hover {
                cursor: not-allowed;

                background-color: transparent;
            }
        `}
`
const ModelSelectionTitleBox = styled.div`
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    grid-gap: 10px;
`
const ModelLeftSide = styled.div`
    display: flex;
    grid-gap: 2px;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
`
const ModelTitle = styled.div`
    color: ${(props) => props.theme.colors.white};
    font-size: 14px;
    font-weight: 500;
`
const ModelSubTitle = styled.div`
    font-size: 14px;
    font-weight: 400;
    line-height: 1.5;
    color: ${(props) => props.theme.colors.greyScale5};
`
const ModelPowerBox = styled.div`
    display: flex;
    align-items: center;
    justify-content: flex-start;
`
const ModelRightSide = styled.div`
    display: flex;
    grid-gap: 5px;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
`

const PowerUpCounterText = styled.div`
    font-size: 15px;
    background: ${(props) => props.theme.colors.headerGradient};
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    white-space: pre-wrap;
    font-size: 14px;
    text-align: left;
    padding-left: 15px;
    white-space: nowrap;
`

const PromptTemplateContainer = styled.div`
    display: flex;
    flex-direction: column;
    width: 100%;
    box-sizing: border-box;
    margin-bottom: 50px;
`

const AIKeyContainer = styled.div`
    display: flex;
    flex-direction: column;
    width: 100%;
    box-sizing: border-box;
    padding: 10px;
`

const AImodelSubTitle = styled.div`
    font-size: 13px;
    font-weight: 400;
    line-height: 1.5;
    color: ${(props) => props.theme.colors.greyScale5};
`
