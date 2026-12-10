import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChatComposer } from '@/components/exg/ChatComposer';

vi.mock('@/lib/i18n', () => ({ useI18n: () => ({ lang: 'ro' }) }));

describe('chat photo sources', () => {
  it('opens camera separately from gallery and forwards the captured photo', () => {
    const onPhoto = vi.fn();
    const { container } = render(<ChatComposer value="" onChange={vi.fn()} onSend={vi.fn()} onPhoto={onPhoto} />);
    const camera = container.querySelector<HTMLInputElement>('input[capture="environment"]');
    const gallery = container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])');
    if (!camera || !gallery) throw new Error('Missing photo inputs');
    const cameraClick = vi.spyOn(camera, 'click');
    const galleryClick = vi.spyOn(gallery, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Adaugă o poză' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cameră' }));
    expect(cameraClick).toHaveBeenCalledTimes(1);
    expect(galleryClick).not.toHaveBeenCalled();
    const photo = new File(['photo'], 'camera.jpg', { type: 'image/jpeg' });
    fireEvent.change(camera, { target: { files: [photo] } });
    expect(onPhoto).toHaveBeenCalledWith(photo);
    fireEvent.click(screen.getByRole('button', { name: 'Adaugă o poză' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Poze' }));
    expect(galleryClick).toHaveBeenCalledTimes(1);
    fireEvent.change(camera, { target: { files: [] } });
    expect(onPhoto).toHaveBeenCalledTimes(1);
  });
});