import type { StorageHooks } from '../../storage/hooks/types'
import type { DiscordEvent, DiscordEventAction } from '../types'
import { ChatEventActionProcessor } from '../../chat-bots/storage-hooks'

export const DISCORD_INTEGRATION_HOOKS: StorageHooks = {
    processDiscordEventAction: {
        collection: 'discordEventAction',
        operation: 'create',
        numberOfGroups: 0,
        function: async (context) => {
            const processor = new ChatEventActionProcessor<
                DiscordEvent,
                DiscordEventAction
            >({
                ...context,
                chatEventCollection: 'discordEvent',
                chatEventActionCollection: 'discordEventAction',
                openGraphIOAppId: context.getConfig().content_sharing
                    ?.opengraph_app_id,
                environment: context.getConfig().deployment?.environment,
            })
            const discordEventAction = await context.getObject<
                DiscordEventAction
            >()

            try {
                await processor.processChatEventAction(discordEventAction)
            } catch (err) {
                await context.captureException(err)
            }
        },
    },
}
