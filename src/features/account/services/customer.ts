'use server';

import { getSession } from '@/features/auth/utils/session';
import { revalidatePath } from 'next/cache';
import { getRedisClient } from '@/lib/redis';
import { sanitizeUserError } from '@/lib/error-sanitizer';

const getAccountDetailsCacheKey = (userId: number | string) => `user:${userId}:details`;

export type AccountDetails = {
  first_name: string;
  last_name: string;
  display_name: string;
  email: string;
};

export type AccountDetailsState = {
  success: boolean;
  message: string;
  error?: string;
};

function getStoreUrl() {
  return process.env.NEXT_PUBLIC_WOOCOMMERCE_STORE_URL?.replace(/\/$/, '') || 'https://dashboard.abbeygate-business.com';
}

export async function getAccountDetails(userId: number): Promise<AccountDetails | null> {
  // Exports of a 'use server' file are callable from the browser with any arguments,
  // so never trust userId on its own — it must belong to the signed-in customer.
  const session = await getSession();
  if (!session || Number(session.userId) !== Number(userId)) return null;

  const redis = getRedisClient();
  const cacheKey = getAccountDetailsCacheKey(userId);

  // 1. Check Redis cache first (~5ms)
  if (redis) {
    try {
      const cached = await redis.get<AccountDetails>(cacheKey);
      if (cached && typeof cached === 'object' && 'email' in cached) {
        return cached;
      }
    } catch (err) {
      console.warn('Redis read error for account details:', err);
    }
  }

  // 2. Cache Miss: Fetch from WordPress headless account endpoint
  try {
    const storeUrl = getStoreUrl();
    const response = await fetch(`${storeUrl}/wp-json/headless/v1/account/${userId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'x-headless-secret': process.env.WP_HEADLESS_SECRET || '',
      },
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as AccountDetails;

    // 3. Populate Redis cache for instant future loads
    if (redis && data) {
      try {
        await redis.set(cacheKey, data);
      } catch (err) {
        console.warn('Redis write error for account details:', err);
      }
    }

    return data;
  } catch (error) {
    console.error('Failed to fetch account details:', error);
    return null;
  }
}

export async function updateAccountDetails(
  _prevState: AccountDetailsState | null,
  formData: FormData
): Promise<AccountDetailsState> {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, message: 'Not authenticated.' };
    }

    const first_name = formData.get('first_name') as string;
    const last_name = formData.get('last_name') as string;
    const display_name = formData.get('display_name') as string;
    const email = formData.get('email') as string;
    const current_password = formData.get('current_password') as string;
    const new_password = formData.get('new_password') as string;
    const confirm_new_password = formData.get('confirm_new_password') as string;

    if (new_password && new_password !== confirm_new_password) {
      return { success: false, message: 'New passwords do not match.' };
    }

    const storeUrl = getStoreUrl();
    const response = await fetch(`${storeUrl}/wp-json/headless/v1/account/${session.userId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-headless-secret': process.env.WP_HEADLESS_SECRET || '',
      },
      body: JSON.stringify({
        first_name,
        last_name,
        display_name,
        email,
        current_password,
        new_password,
      }),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Failed to update account details.');
    }

    // Immediately update Redis cache with new details so Dashboard & Details reflect it instantly
    const redis = getRedisClient();
    if (redis) {
      try {
        await redis.set(getAccountDetailsCacheKey(session.userId), {
          first_name,
          last_name,
          display_name,
          email,
        });
      } catch (err) {
        console.warn('Redis update error for account details:', err);
      }
    }

    revalidatePath('/account/details');
    revalidatePath('/account/dashboard');

    return {
      success: true,
      message: 'Account details updated successfully.',
    };
  } catch (error: unknown) {
    console.error('Update account details error:', error);
    const sanitized = sanitizeUserError(error, 'An unexpected error occurred while updating details.');
    return {
      success: false,
      message: sanitized,
      error: sanitized,
    };
  }
}
