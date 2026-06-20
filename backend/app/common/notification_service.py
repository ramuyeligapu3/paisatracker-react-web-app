import asyncio
from firebase_admin import messaging
from backend.app.models.models import UserModel

async def send_push_notification(user: UserModel, title: str, body: str, data: dict = None) -> None:
    """
    Sends a push notification to all registered FCM tokens for the specified user.
    If a token is expired or unregistered, it automatically removes it from the user's record.
    """
    if not user.fcm_tokens:
        print(f"[FCM] User {user.email} has no registered FCM tokens. Skipping notification.")
        return

    tokens = list(user.fcm_tokens)
    print(f"[FCM] Sending push notification to {user.email} on {len(tokens)} device(s)...")

    messages = []
    for token in tokens:
        # Construct message details
        # Ensure all data values are strings as required by FCM
        data_payload = {}
        if data:
            for k, v in data.items():
                data_payload[str(k)] = str(v)

        messages.append(
            messaging.Message(
                notification=messaging.Notification(
                    title=title,
                    body=body
                ),
                data=data_payload,
                token=token,
            )
        )

    if not messages:
        return

    try:
        # Run synchronous firebase messaging call in an executor to avoid blocking the async event loop
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(
            None,
            lambda: messaging.send_each(messages)
        )

        invalid_tokens = []
        for idx, resp in enumerate(response.responses):
            token_sent = tokens[idx]
            if resp.success:
                print(f"[FCM] Notification successfully sent to device index {idx} (message ID: {resp.message_id})")
            else:
                exc = resp.exception
                error_code = getattr(exc, 'code', None)
                print(f"[FCM] Failed to send to device index {idx}. Error code: {error_code}, Message: {exc}")
                
                # Check for inactive/unregistered tokens to clean up
                # Common FCM error codes for expired/invalid tokens: 'registration-token-not-registered' or 'invalid-argument'
                if error_code in ['registration-token-not-registered', 'invalid-argument'] or 'NOT_FOUND' in str(exc) or 'INVALID_ARGUMENT' in str(exc):
                    invalid_tokens.append(token_sent)

        # Cleanup invalid tokens in the database
        if invalid_tokens:
            print(f"[FCM] Cleaning up {len(invalid_tokens)} invalid/expired token(s) for user {user.email}")
            updated_tokens = [t for t in user.fcm_tokens if t not in invalid_tokens]
            user.fcm_tokens = updated_tokens
            await user.save()

    except Exception as e:
        print(f"[FCM] Unexpected error sending push notifications: {e}")
