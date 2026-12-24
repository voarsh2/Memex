import type { StorageHooks } from '../../storage/hooks/types'
import type { SlackEvent, SlackEventAction } from '../types'
import { ChatEventActionProcessor } from '../../chat-bots/storage-hooks'

export const SLACK_INTEGRATION_HOOKS: StorageHooks = {
    processSlackEventAction: {
        collection: 'slackEventAction',
        operation: 'create',
        numberOfGroups: 0,
        function: async (context) => {
            const processor = new ChatEventActionProcessor<
                SlackEvent,
                SlackEventAction
            >({
                ...context,
                chatEventCollection: 'slackEvent',
                chatEventActionCollection: 'slackEventAction',
                openGraphIOAppId: context.getConfig().content_sharing
                    ?.opengraph_app_id,
                environment: context.getConfig().deployment?.environment,
            })
            const slackEventAction = await context.getObject<SlackEventAction>()

            try {
                await processor.processChatEventAction(slackEventAction)
            } catch (err) {
                await context.captureException(err)
            }
        },
    },
}
