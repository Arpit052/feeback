// Connects the Freighter browser wallet, so a visitor can use their own testnet account.
import { getNetworkDetails, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import { Networks } from "@stellar/stellar-sdk";
import { ChainError, accountExists, fund, type ExternalSigner } from "./chain.ts";

export async function connectFreighter(): Promise<ExternalSigner> {
  const installed = await isConnected().catch(() => ({ isConnected: false }));
  if (!installed.isConnected) {
    throw new ChainError("Freighter is not installed in this browser. Get it from freighter.app, or switch back to the test wallet.");
  }
  const access = await requestAccess();
  if (access.error || !access.address) {
    throw new ChainError("Freighter did not share an account. Allow this site in Freighter, or switch back to the test wallet.");
  }
  const net = await getNetworkDetails();
  if (net.networkPassphrase !== Networks.TESTNET) {
    throw new ChainError("Freighter is on another network. Switch it to Testnet, then reload this page.");
  }
  const address = access.address;
  if (!(await accountExists(address))) await fund(address);
  return {
    publicKey: () => address,
    async signXdr(xdr: string) {
      const r = await signTransaction(xdr, { networkPassphrase: Networks.TESTNET, address });
      if (r.error || !r.signedTxXdr) throw new ChainError("Freighter did not sign the transaction, so nothing was sent.");
      return r.signedTxXdr;
    },
  };
}
