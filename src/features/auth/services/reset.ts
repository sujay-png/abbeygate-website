'use server';

import { headers } from 'next/headers';
import { authRateLimit } from '@/lib/rate-limit';
import { getWooStoreUrl } from '@/lib/woocommerce/config';
import { sanitizeUserError } from '@/lib/error-sanitizer';

export type ResetPasswordState = {
  success: boolean;
  message: string;
  error?: string;
};

export async function resetCustomerPassword(
  prevState: ResetPasswordState | null,
  formData: FormData
): Promise<ResetPasswordState> {
  try {
    const requestHeaders = await headers();
    const ip = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const { success } = await authRateLimit.limit(`reset-password:${ip}`);
    if (!success) {
      return { success: false, message: 'Too many password reset attempts. Please try again shortly.' };
    }

    const key = formData.get('key') as string;
    const login = formData.get('login') as string;
    const password = formData.get('password') as string;
    const confirmPassword = formData.get('confirmPassword') as string;

    if (!key || !login) {
      return { success: false, message: 'Invalid or missing reset token.' };
    }

    if (!password || !confirmPassword) {
      return { success: false, message: 'Please enter a new password.' };
    }

    if (password !== confirmPassword) {
      return { success: false, message: 'Passwords do not match.' };
    }

    if (password.length < 8) {
      return { success: false, message: 'Password must be at least 8 characters long.' };
    }

    // Call the custom WP REST API endpoint we created
    const storeUrl = getWooStoreUrl();
    
    const response = await fetch(`${storeUrl}/wp-json/headless/v1/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-headless-secret': process.env.WP_HEADLESS_SECRET || '',
      },
      body: JSON.stringify({
        key,
        login,
        password,
      }),
      // Don't cache this request
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Failed to reset password.');
    }

    return {
      success: true,
      message: 'Password successfully updated! You can now log in.',
    };
  } catch (error: unknown) {
    console.error('Password reset error:', error);
    const sanitized = sanitizeUserError(error, 'An unexpected error occurred while resetting the password.');

    return {
      success: false,
      message: sanitized,
      error: sanitized,
    };
  }
}

export async function requestPasswordReset(
  prevState: ResetPasswordState | null,
  formData: FormData
): Promise<ResetPasswordState> {
  try {
    const requestHeaders = await headers();
    const ip = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const { success } = await authRateLimit.limit(`lost-password:${ip}`);
    if (!success) {
      return { success: false, message: 'Too many password reset requests. Please try again shortly.' };
    }

    const email = formData.get('email') as string;

    if (!email) {
      return { success: false, message: 'Please enter your email address.' };
    }

    const storeUrl = getWooStoreUrl();
    
    const response = await fetch(`${storeUrl}/wp-json/headless/v1/lost-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-headless-secret': process.env.WP_HEADLESS_SECRET || '',
      },
      body: JSON.stringify({ email }),
      cache: 'no-store',
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Failed to send reset email.');
    }

    return {
      success: true,
      message: 'If an account exists with that email, a password reset link has been sent.',
    };
  } catch (error: unknown) {
    console.error('Password reset request error:', error);
    const sanitized = sanitizeUserError(error, 'An unexpected error occurred while requesting a password reset.');

    return {
      success: false,
      message: sanitized,
      error: sanitized,
    };
  }
}
