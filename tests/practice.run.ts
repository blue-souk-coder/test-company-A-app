import { test } from '@playwright/test'
import { practice } from './practice'
import { chat } from './practice.chat'

test('setup', () => practice())
test('chat', () => chat())
