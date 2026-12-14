// Related codes can share a recovery step. Keep their meanings distinct.
type Guide = { topic: string; codes: Record<string, string>; next: string }
export const guides: Guide[] = [
  {
    topic: 'Sign-in and access',
    codes: {
      AUTHENTICATION_REQUIRED: 'Sign in to continue',
      AUTH_REQUIRED: 'Sign in to continue',
      UNAUTHORIZED: 'Sign in to continue'
    },
    next: 'Keep any unfinished work open. Sign in with the account you use for this guild, then return to this page.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      AUTH_FAILED: 'Sign-in could not be completed',
      LOGIN_INVALID_CREDENTIALS: 'Sign-in details weren’t accepted',
      INVALID_CREDENTIALS: 'The account details weren’t accepted'
    },
    next: 'Check the email address and the sign-in method you used to register. Use the password reset link if you need a new password.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      SESSION_EXPIRED: 'Your sign-in has expired',
      SESSION_REFRESH_FAILURE: 'Your sign-in could not be renewed'
    },
    next: 'Save a copy of unfinished edits. Open the sign-in page again, then return to the original task.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      ACCOUNT_BANNED: 'Access to the account is suspended'
    },
    next: 'Review the suspension message. Follow the support link there to request a review.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      PASSWORD_MISMATCH: 'The two passwords differ'
    },
    next: 'Re-enter the same new password in both fields. Check for an extra space before you submit.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      PASSWORD_TOO_SHORT: 'Choose a longer password',
      PASSWORD_VALIDATION_FAILED:
        'The new password doesn’t meet the requirements'
    },
    next: 'Review the requirements beside the password field. Choose a longer password and confirm it in both fields.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      EMAIL_VALIDATION_FAILED: 'Check your email address'
    },
    next: 'Check the spelling, domain and any spaces at either end of the address.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      EMAIL_NOT_CONFIRMED: 'Email confirmation is incomplete',
      EMAIL_VERIFICATION_FAILED: 'Email verification failed'
    },
    next: 'Open the most recent confirmation email for this address. If the link has expired, request a new one from the sign-in screen.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      EMAIL_SEND_FAILED: 'The email could not be sent'
    },
    next: 'Check the address, inbox and spam folder. Give the message a few minutes before requesting another email.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      INVALID_RESET_LINK: 'The password reset link isn’t valid',
      PASSWORD_RESET_FAILED: 'Password reset didn’t finish'
    },
    next: 'Use the latest reset email. If it no longer works, request another link and complete the reset in the same browser.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      SIGNUP_FAILED: 'Account creation didn’t finish'
    },
    next: 'Check for a confirmation email before starting again. If you already have an account, sign in with it.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      FORBIDDEN: 'Your current role doesn’t include this action',
      ACCESS_DENIED: 'Your current role doesn’t include this action',
      INSUFFICIENT_PERMISSIONS: 'Your current role doesn’t include this action',
      PERMISSION_DENIED: 'Your current role doesn’t include this action'
    },
    next: 'Check which guild and account are selected. Ask a guild leader to confirm your role if you expect access.'
  },
  {
    topic: 'Sign-in and access',
    codes: {
      ADMIN_ACCESS_FAILED: 'Administrator access could not be confirmed',
      ADMIN_ACCESS_REQUIRED: 'This action needs administrator access',
      ADMIN_PASSWORD_FAILED: 'The administrator password check failed'
    },
    next: 'Check that you’re using the intended account. If the problem persists, ask an app administrator to review the request.'
  },
  {
    topic: 'Account and profile',
    codes: {
      USER_PROFILE_NOT_FOUND: 'The selected profile could not be found',
      PROFILE_NOT_FOUND: 'The selected profile could not be found',
      USER_NOT_FOUND: 'The selected account could not be found'
    },
    next: 'Check the signed-in account and guild. Finish any pending profile setup, then reopen the profile from the member list.'
  },
  {
    topic: 'Account and profile',
    codes: {
      PLAYER_ID_INVALID: 'Check the player ID',
      PLAYER_ID_VALIDATION_FAILED: 'Check the player ID'
    },
    next: 'Use the player ID for the intended Tacticus account. Copy it again from the game and remove any spaces at either end.'
  },
  {
    topic: 'Account and profile',
    codes: {
      PLAYER_CLAIM_FAILED: 'Player linking could not be confirmed',
      PLAYER_VERIFICATION_FAILED: 'The player details could not be verified'
    },
    next: 'Check whether your player already appears on your profile. If it doesn’t, confirm the player name and guild with a leader before starting again.'
  },
  {
    topic: 'Account and profile',
    codes: {
      PROFILE_UPDATE_FAILED: 'Your profile update is unconfirmed',
      PROFILE_VALIDATION_FAILED: 'A profile field needs a correction'
    },
    next: 'Keep a copy of your changes. Check the highlighted fields and review your current profile before saving again.'
  },
  {
    topic: 'Account and profile',
    codes: {
      ACCOUNT_DELETE_VALIDATION:
        'The account deletion confirmation doesn’t match'
    },
    next: 'Read the confirmation prompt carefully. If you’re unsure, cancel and return to your profile. The confirmation must match exactly to proceed.'
  },
  {
    topic: 'Account and profile',
    codes: {
      DELETE_ACCOUNT_FAILED: 'Account deletion could not be confirmed',
      ACCOUNT_DELETE_FAILED: 'Account deletion could not be confirmed'
    },
    next: 'Check your account status and any confirmation message. Contact support before repeating a deletion request.'
  },
  {
    topic: 'Account and profile',
    codes: {
      EXPORT_REQUEST_FAILED: 'The export request is unconfirmed',
      EXPORT_STATUS_CHECK_FAILED: 'The export status could not be checked'
    },
    next: 'Open the export section of your profile and check for an existing request. Wait for it to finish before starting another.'
  },
  {
    topic: 'Account and profile',
    codes: {
      THEME_SAVE_FAILED: 'The display choice may be unsaved',
      THEME_LOAD_FAILED: 'The selected theme could not be loaded'
    },
    next: 'Review the active theme in profile settings. If it still shows the previous choice, select and apply your preferred theme again.'
  },
  {
    topic: 'Forms and files',
    codes: {
      MISSING_REQUIRED: 'Required information is missing',
      MISSING_REQUIRED_FIELDS: 'Required information is missing'
    },
    next: 'Look for an empty required field. Check each section of the form, including collapsed sections, then submit again.'
  },
  {
    topic: 'Forms and files',
    codes: {
      INVALID_INPUT: 'A field needs a correction',
      FORM_VALIDATION_FAILED: 'The form needs a correction',
      VALIDATION_FAILED: 'A field needs a correction',
      VALIDATION_ERROR: 'A field needs a correction',
      SETTINGS_VALIDATION_FAILED: 'A setting is outside the allowed values'
    },
    next: 'Check highlighted fields, allowed ranges and date order. Keep the rest of the form open while you correct the entry.'
  },
  {
    topic: 'Forms and files',
    codes: {
      INVALID_REQUEST: 'The submitted information could not be read',
      INVALID_REQUEST_FORMAT: 'The format of the request wasn’t recognised'
    },
    next: 'Keep a copy of your work and reopen the form. Check the required format before resubmitting.'
  },
  {
    topic: 'Forms and files',
    codes: {
      FILE_TYPE_INVALID: 'That file format isn’t supported',
      FILE_SIZE_EXCEEDED: 'The file exceeds the upload limit'
    },
    next: 'Check the accepted file types and size limit on the upload screen. Export a supported copy and keep your original file.'
  },
  {
    topic: 'Forms and files',
    codes: {
      FILE_UPLOAD_FAILED: 'The upload could not be confirmed'
    },
    next: 'Check whether the file is already listed. If it’s missing, check the file size and connection before choosing it again.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      GUILD_ALREADY_EXISTS: 'This guild is already registered'
    },
    next: 'Look for the existing guild in setup. If you want to join it, ask the current leader for an invitation.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      PROTECTED_GUILD_CODE: 'The selected guild code is reserved'
    },
    next: 'Check the guild you selected. If it’s already registered, use the existing guild’s invitation.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      GUILD_NOT_FOUND: 'No matching guild was found',
      GUILD_LOAD_FAILED: 'The guild could not be opened',
      INVALID_GUILD_CODE: 'The guild code isn’t valid'
    },
    next: 'Check your current guild selection and try opening it from the directory. If you’re joining, confirm the invitation with a leader.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      PLAYER_NOT_FOUND: 'The player isn’t in the selected roster'
    },
    next: 'Check the guild, player name and latest roster import. A new member may be waiting for the next import.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      GUILD_CREATION_FAILED: 'The new guild could not be confirmed',
      CLUSTER_CREATION_FAILED: 'The new cluster could not be confirmed'
    },
    next: 'Check for an existing guild or cluster before trying again. Return to setup and continue any unfinished steps.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      ONBOARDING_CONFIG_FAILED: 'Guild settings could not be applied',
      ONBOARDING_WIZARD_FAILED: 'Guild setup needs another step',
      ONBOARDING_MIN_GUILDS: 'Too few guilds were selected'
    },
    next: 'Return to the setup checklist. Review the selected guilds and the requirements shown on the unfinished step.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      GUILD_CONFIG_SAVE_FAILED: 'Guild settings may be unsaved',
      MEMBER_MANAGEMENT_FAILED: 'The member change is unconfirmed',
      SETTINGS_SAVE_FAILED: 'A settings change could not be confirmed',
      ADMIN_OPERATION_FAILED: 'The administrator action is unconfirmed'
    },
    next: 'Review the current settings or member list. If your change is missing, check your role and apply only the outstanding edit.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      INVALID_API_KEY: 'The game connection could not be verified',
      API_KEY_INVALID: 'The game connection could not be verified',
      API_KEY_TEST_FAILED: 'The API key test failed',
      API_VALIDATION_FAILED: 'The game connection could not be verified',
      ONBOARDING_API_KEY_INVALID: 'Setup could not verify the guild key'
    },
    next: 'Check the type of connection requested. Player and guild settings use different keys. Keep the value private and use the test control in settings.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      API_KEY_LOAD_FAILED: 'Saved connection settings could not be loaded',
      API_KEY_SAVE_FAILED: 'The change to your API key is unconfirmed'
    },
    next: 'Check the connection status in settings before trying again. Keep the key out of support messages and screenshots.'
  },
  {
    topic: 'Guilds and setup',
    codes: {
      SYNC_FAILED: 'A data sync didn’t finish',
      SYNC_FAILURE: 'A data sync didn’t finish'
    },
    next: 'Check the last successful sync for your guild. If the data remains out of date, ask a leader to check the guild connection.'
  },
  {
    topic: 'Raids and reports',
    codes: {
      BOSS_DATA_LOAD_FAILED: 'Boss details could not be loaded',
      PLAYER_STATS_LOAD_FAILED: 'Player stats could not be loaded',
      HISTORICAL_DATA_FAILED: 'Past results could not be retrieved',
      STATS_FETCH_FAILED: 'Report data could not be retrieved'
    },
    next: 'Check the selected season and guild. Reopen the report after the next sync. Missing results can also mean the selected encounter has no recorded attempts.'
  },
  {
    topic: 'Raids and reports',
    codes: {
      INVALID_LEADERBOARD_TYPE: 'That ranking isn’t available',
      INVALID_SEASON: 'That season isn’t available',
      INVALID_TIER: 'That tier isn’t available'
    },
    next: 'Reopen the report from the menu. Choose a season, tier and ranking from the available options.'
  },
  {
    topic: 'Raids and reports',
    codes: {
      LEADERBOARD_LOAD_FAILED: 'The rankings could not be loaded',
      META_ANALYSIS_FAILED: 'The analysis could not be calculated',
      PERFORMANCE_CALCULATION_FAILED: 'The comparison could not be calculated'
    },
    next: 'Check that the selected season and filters include completed battles. If the report still fails, check service status.'
  },
  {
    topic: 'Raids and reports',
    codes: {
      TOKEN_ASSIGNMENT_FAILED: 'The assignment change is unconfirmed',
      ASSIGNMENT_CLEAR_FAILED: 'The assignment may still be in place'
    },
    next: 'Check the player and encounter on the assignment board. Confirm what is already assigned before making another change.'
  },
  {
    topic: 'Raids and reports',
    codes: {
      TOKEN_DATA_LOAD_FAILED: 'Token details could not be loaded',
      ASSIGNMENT_STATS_FAILED: 'Assignment totals are unavailable',
      AVAILABILITY_CHECK_FAILED: 'Availability could not be checked'
    },
    next: 'Check the latest raid activity and the selected encounter. Wait for the data to refresh before reallocating a player’s tokens.'
  },
  {
    topic: 'Raids and reports',
    codes: {
      UPCOMING_ASSIGNMENTS_EMPTY: 'No upcoming assignments were found',
      UPCOMING_ASSIGNMENTS_FAILED: 'Upcoming assignments could not be loaded'
    },
    next: 'Check that a plan exists for the selected season and upcoming encounter. Ask an officer whether the assignments have been prepared.'
  },
  {
    topic: 'Raids and reports',
    codes: {
      NOTES_UPDATE_FAILED: 'The note may be unsaved',
      BOSS_PREFERENCES_FAILED: 'Boss preferences could not be confirmed'
    },
    next: 'Keep a copy of your edits. Check the saved note or boss preference before submitting it again.'
  },
  {
    topic: 'Discord and alerts',
    codes: {
      WEBHOOK_DISABLED: 'The notification route is switched off',
      WEBHOOK_NOT_CONFIGURED: 'A notification destination is missing'
    },
    next: 'Ask a leader to check the destination and whether this notification is enabled. Confirm the intended channel before testing.'
  },
  {
    topic: 'Discord and alerts',
    codes: {
      DISCORD_WEBHOOK_INVALID: 'The Discord destination isn’t valid',
      INVALID_WEBHOOK_URL: 'The Discord destination isn’t valid',
      WEBHOOK_URL_INVALID: 'The Discord destination isn’t valid'
    },
    next: 'Check that the selected Discord webhook is still available. Use the webhook settings for the intended channel and keep its URL private.'
  },
  {
    topic: 'Discord and alerts',
    codes: {
      WEBHOOK_CONFIG_FAILED: 'Webhook settings could not be confirmed',
      WEBHOOK_LOAD_FAILED: 'Webhook settings could not be loaded',
      WEBHOOK_SAVE_FAILED: 'Webhook changes are unconfirmed'
    },
    next: 'Reopen the notification settings and check the saved destination. If nothing changed, ask a guild leader to review the configuration.'
  },
  {
    topic: 'Discord and alerts',
    codes: {
      INVALID_EVENT_TYPE: 'This event isn’t available for notifications'
    },
    next: 'Choose an event listed in the notification settings. Check that it’s enabled for the selected destination.'
  },
  {
    topic: 'Discord and alerts',
    codes: {
      MESSAGE_TOO_LONG: 'The message is too long'
    },
    next: 'Shorten the message or split it at a natural break. Check the preview before sending it again.'
  },
  {
    topic: 'Discord and alerts',
    codes: {
      DISCORD_API_ERROR: 'Delivery could not be confirmed',
      DISCORD_API_FAILED: 'Delivery could not be confirmed',
      DISCORD_API_FAILURE: 'The Discord request is unconfirmed',
      DISCORD_MESSAGE_FAILED: 'The Discord message may not have arrived',
      NOTIFICATION_SEND_FAILED: 'Delivery could not be confirmed',
      WEBHOOK_TEST_FAILED: 'The test message is unconfirmed'
    },
    next: 'Check whether the message already arrived in the intended channel. If it didn’t, check the destination and service status before retrying.'
  },
  {
    topic: 'Services and data',
    codes: {
      ALREADY_EXISTS: 'A matching record already exists',
      DUPLICATE_REQUEST: 'A matching request already exists'
    },
    next: 'Check the current list and any confirmation message. Open the existing item instead of creating a second one.'
  },
  {
    topic: 'Services and data',
    codes: {
      CONFLICT: 'The saved version may have changed'
    },
    next: 'Keep your draft. Compare it with the latest version and reapply just the fields you still want to change.'
  },
  {
    topic: 'Services and data',
    codes: {
      NOT_FOUND: 'The requested item is unavailable',
      RESOURCE_NOT_FOUND: 'The requested item is unavailable'
    },
    next: 'Open the current list and check whether the item has moved or was removed. Use the latest link if one is available.'
  },
  {
    topic: 'Services and data',
    codes: {
      RATE_LIMITED: 'Too many requests arrived together'
    },
    next: 'Pause before trying again. If the message includes a wait time, let it pass before refreshing or resubmitting.'
  },
  {
    topic: 'Services and data',
    codes: {
      CONNECTION_TIMEOUT: 'The connection timed out',
      NETWORK_INTERRUPTED: 'The connection was interrupted',
      NETWORK_ERROR: 'A network request failed'
    },
    next: 'Check your connection. For a save or submission, check the current record before trying again. For a report, reload the affected section.'
  },
  {
    topic: 'Services and data',
    codes: {
      EXTERNAL_API_ERROR: 'A connected service could not respond',
      EXTERNAL_SERVICE_ERROR: 'A connected service could not respond',
      TACTICUS_API_ERROR: 'A connected service could not respond',
      TACTICUS_API_FAILURE: 'The game service did not confirm the request',
      SERVICE_UNAVAILABLE: 'The service is temporarily unavailable',
      LOKI_API_FAILURE: 'A connected service could not respond'
    },
    next: 'Check service status and try again after the interruption. For a game data request, check the last successful sync as well.'
  },
  {
    topic: 'Services and data',
    codes: {
      DATA_FETCH_FAILED: 'The data could not be loaded',
      DATABASE_CONNECTION_FAILED: 'The app could not connect to stored data',
      DATABASE_QUERY_FAILED: 'The data request could not be completed',
      FETCH_FAILED: 'The requested information is unavailable',
      DATABASE_ERROR: 'Saved data could not be read or confirmed'
    },
    next: 'Keep any unsaved work. Check service status, then reopen the affected section. Confirm the latest values before repeating a save.'
  },
  {
    topic: 'Services and data',
    codes: {
      DATA_SAVE_FAILED: 'The save could not be confirmed',
      DATABASE_UPDATE_FAILED: 'The save could not be confirmed',
      UPDATE_FAILED: 'The save could not be confirmed'
    },
    next: 'Keep a copy of your edits. Read the latest saved values before trying again so you don’t overwrite another change.'
  },
  {
    topic: 'Services and data',
    codes: {
      IMAGE_LOAD_FAILED: 'An image could not be loaded',
      UI_COMPONENT_ERROR: 'Part of the page could not be displayed'
    },
    next: 'Retry the affected section. If it stays blank, keep a copy of unsaved edits before refreshing the page.'
  },
  {
    topic: 'Services and data',
    codes: {
      DECRYPTION_FAILED: 'A required application service is unavailable',
      ENCRYPTION_ERROR: 'A required application service is unavailable',
      ENCRYPTION_FAILED: 'A required application service is unavailable',
      CONFIGURATION_ERROR: 'A required setting is missing or invalid',
      SERVICE_ROLE_MISSING: 'A required application service is unavailable'
    },
    next: 'Check service status. If this continues, report the page, time and code to support. Leave private settings and connection details out of the report.'
  },
  {
    topic: 'Services and data',
    codes: {
      INTERNAL_ERROR: 'The app could not complete the request',
      INTERNAL_SERVER_ERROR: 'The app could not complete the request',
      UNKNOWN_ERROR: 'The app couldn’t identify what went wrong'
    },
    next: 'Check service status. Confirm whether any change was saved before retrying. If this repeats, include the code and page when you contact support.'
  }
]
