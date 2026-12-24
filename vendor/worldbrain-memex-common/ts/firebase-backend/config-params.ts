import type {
    FunctionsConfig,
    FunctionsConfigGetter,
    RequiredFunctionParamsModules,
} from './types'

export const setupFunctionsConfig = ({
    defineSecret,
    defineString,
}: RequiredFunctionParamsModules): FunctionsConfigGetter => () => {
    // prettier-ignore
    return {
        social_previews: {
            web_ui_bundles: process.env.WEB_UI_BUNDLES,
        },
        content_sharing: {
            // opengraph_app_id: defineSecret('OPENGRAPH_APP_ID').value(),
            // cloudflare_worker_credentials: defineSecret('CLOUDFLARE_WORKER_CREDS').value(),
            opengraph_app_id: process.env.CONTENT_SHARING_OPENGRAPH_APP_ID,
            cloudflare_worker_credentials: process.env.CONTENT_SHARING_CLOUDFLARE_WORKER_CREDENTIALS
        },
        deployment: {
            // environment: defineString('DEPLOYMENT_ENVIRONMENT').value() as FunctionsConfig['deployment']['environment'],
            environment: process.env.DEPLOYMENT_ENVIRONMENT as FunctionsConfig['deployment']['environment']
        },
        airtable: {
            // api_key: defineSecret('AIRTABLE_API_KEY').value(),
            // customers_base: defineString('AIRTABLE_CUSTOMERS_BASE').value(),
            api_key: process.env.AIRTABLE_API_KEY,
            customers_base: process.env.AIRTABLE_CUSTOMERS_BASE,
        },
        loops: {
            // api_key: defineSecret('AIRTABLE_API_KEY').value(),
            // customers_base: defineString('AIRTABLE_CUSTOMERS_BASE').value(),
            api_key: process.env.LOOPS_API_KEY,
        },
        featurebase: {
            // api_key: defineSecret('AIRTABLE_API_KEY').value(),
            // customers_base: defineString('AIRTABLE_CUSTOMERS_BASE').value(),
            api_key: process.env.FEATUREBASE_API_KEY,
            sso_key: process.env.FEATUREBASE_SSO_KEY,
        },
        getstreams: {
            // key: defineSecret('GETSTREAMS_API_KEY').value(),
            // secret: defineSecret('GETSTREAMS_API_SECRET').value(),
            key: process.env.GETSTREAMS_API_KEY,
            secret: process.env.GETSTREAMS_API_SECRET,
        },
        chargebee: {
            // site: defineString('CHARGEBEE_SITE').value(),
            // api_key: defineSecret('CHARGEBEE_API_KEY').value()
            site: process.env.CHARGEBEE_SITE,
            api_key: process.env.CHARGEBEE_API_KEY,
        },
        countly: {
            // app_domain: defineString('COUNTLY_APP_DOMAIN').value(),
            // app_key: defineSecret('COUNTLY_APP_KEY').value(),
            app_domain: process.env.COUNTLY_APP_DOMAIN,
            app_key: process.env.COUNTLY_APP_KEY,
        },
        twilio: {
            // sid: defineString('TWILIO_ACCOUNT_SID').value(),
            // token: defineSecret('TWILIO_AUTH_TOKEN').value(),
            sid: process.env.TWILIO_SID,
            token: process.env.TWILIO_TOKEN,
        },
        sentry: {
            // dsn: defineString('SENTRY_DSN').value()
            dsn: process.env.SENTRY_DSN
        },
    }
}

// OPENGRAPH_APP_ID CLOUDFLARE_WORKER_CREDS AIRTABLE_API_KEY GETSTREAMS_API_KEY GETSTREAMS_API_SECRET CHARGEBEE_API_KEY COUNTLY_APP_KEY TWILIO_AUTH_TOKEN
