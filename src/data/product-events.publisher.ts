import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import type { ProductEvent } from '../models/product-event';
import { config } from '../shared/config';

/** Source de los eventos product.* en el bus (regla ctv-rule-products-<env>). */
export const PRODUCT_EVENT_SOURCE = 'ctv.products';

export interface ProductEventsPublisher {
  /** Publica un evento; lanza si EventBridge lo rechaza. Devuelve el id del evento. */
  publish(event: ProductEvent): Promise<string | undefined>;
}

class EventBridgeProductEventsPublisher implements ProductEventsPublisher {
  private client?: EventBridgeClient;

  async publish(event: ProductEvent): Promise<string | undefined> {
    this.client ??= new EventBridgeClient({ region: config.region });
    const response = await this.client.send(
      new PutEventsCommand({
        Entries: [
          {
            EventBusName: config.eventBusArn,
            Source: PRODUCT_EVENT_SOURCE,
            DetailType: event.detailType,
            Detail: JSON.stringify(event.detail),
          },
        ],
      }),
    );

    if (response.FailedEntryCount && response.FailedEntryCount > 0) {
      const entry = response.Entries?.[0];
      throw new Error(
        `EventBridge rejected ${event.detailType}: ${entry?.ErrorCode} ${entry?.ErrorMessage}`,
      );
    }
    return response.Entries?.[0]?.EventId;
  }
}

export const productEventsPublisher: ProductEventsPublisher =
  new EventBridgeProductEventsPublisher();
