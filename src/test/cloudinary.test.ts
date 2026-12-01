import { describe, expect, it } from 'vitest';
import { cloudinarySignature, parseCloudinaryUsage } from '@/lib/cloudinary';

describe('cloudinary', () => {
  it('signs sorted parameters the way Cloudinary documents', async () => {
    const sig = await cloudinarySignature({ timestamp: 1315060510, public_id: 'sample_image', eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop' }, 'abcd');
    expect(sig).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('reads consumption without inventing missing figures', () => {
    expect(parseCloudinaryUsage({ plan: 'Free', storage: { usage: 2048 }, resources: 3, credits: { usage: 0.1, limit: 25 } })).toEqual({ plan: 'Free', storageBytes: 2048, bandwidthBytes: null, files: 3, creditsUsed: 0.1, creditsLimit: 25 });
  });
});
