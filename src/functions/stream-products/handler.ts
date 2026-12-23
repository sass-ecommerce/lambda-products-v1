import type { DynamoDBBatchResponse, DynamoDBStreamEvent } from 'aws-lambda';
import { productEventsPublisher } from '../../data/product-events.publisher';
import { toProductEvent } from './product-event.mapper';

/**
 * Lee el stream de ctv-tbl-products-write-<env> (solo ítems PRODUCT#, por el
 * filtro de Terraform) y publica product.* en EventBridge. Los registros se
 * procesan en orden; ante el primer fallo se devuelve ese registro como
 * batchItemFailure, así Lambda reintenta desde ahí sin saltarse el orden.
 * Agotados los reintentos, el lote va a la cola ctv-sqs-products-stream-dlq.
 */
export const handler = async (event: DynamoDBStreamEvent): Promise<DynamoDBBatchResponse> => {
  for (const record of event.Records) {
    const sequenceNumber = record.dynamodb?.SequenceNumber ?? '';
    try {
      const productEvent = toProductEvent(record);
      if (!productEvent) continue;

      const eventId = await productEventsPublisher.publish(productEvent);
      console.log(
        JSON.stringify({
          message: 'product event published',
          detailType: productEvent.detailType,
          tenantId: productEvent.detail.tenantId,
          productId: productEvent.detail.productId,
          eventId,
          sequenceNumber,
        }),
      );
    } catch (error) {
      console.error(
        JSON.stringify({
          message: 'product event publish failed',
          sequenceNumber,
          eventName: record.eventName,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return { batchItemFailures: [{ itemIdentifier: sequenceNumber }] };
    }
  }
  return { batchItemFailures: [] };
};
