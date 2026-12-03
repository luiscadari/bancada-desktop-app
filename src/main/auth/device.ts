import type { components } from '@shared/api-types'

export type DevicePlatform = components['schemas']['DevicePlatform']

export function platformOf(platform: NodeJS.Platform): DevicePlatform {
  if (platform === 'win32') return 'windows'
  if (platform === 'darwin') return 'macos'
  return 'linux'
}
