/**
 * 统一接口出口
 * 页面可通过 import { bindDeviceApi, queryUserDetailApi, ... } from '@/api' (或 '../../api') 引用
 */

export * from './config'
export { default as request } from '../utils/request'
export * from './device'
export * from './user'
