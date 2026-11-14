import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import {createVaultStorage} from './secure-vault.mjs';
export const vault=createVaultStorage(SecureStore,Crypto.randomUUID);
