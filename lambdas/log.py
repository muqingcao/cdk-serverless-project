import boto3
import os
import json
import logging
import time
import re

logger = logging.getLogger()
logger.setLevel(logging.INFO) # make sure the logs can be exported
logs_client = boto3.client('logs')
log_group_name = os.environ['LOG_GROUP_NAME']

cloudwatch_client = boto3.client('cloudwatch')
NAMESPACE = 'Assignment4App'
METRIC_NAME = 'TotalObjectSize'

def lambda_handler(event, context):
    for record in event.get('Records', []):
        # for each event JSON, get the event name, bucket and object name
        body = json.loads(record["body"])
        message_str = body.get("Message", "{}")
        s3_event = json.loads(message_str)

        logger.info(f"s3_event: {s3_event}")

        for s3_record in s3_event.get("Records", []):
            log_event = None

            s3_info = s3_record['s3']
            object_name = s3_info['object']['key']
            event_name = s3_record['eventName']


            # if it's a create event, log the event with the object name and its size
            if event_name.startswith("ObjectCreated"):
                logger.info(f"event_name: {event_name}")
                size = s3_info['object'].get('size', 0)
                log_event = {
                    'object_name': object_name,
                    'size_delta': size
                }
                
            
            # if it's a delete event, extract the size from previous log event
            elif event_name.startswith('ObjectRemoved'):
                logger.info(f"event_name: {event_name}")
                end_time = int(time.time() * 1000)
                start_time = end_time - 10 * 60 * 1000
                try:
                    logs = logs_client.filter_log_events(
                        logGroupName=log_group_name,
                        startTime=start_time,
                        endTime=end_time,
                        filterPattern = f'"{object_name}"',
                        limit=1,
                    )
                    
                    for event in logs.get('events', []):
                        message = event['message']
                        logger.info(f"{message}")
                        logger.info(f"object_name: {object_name}")
                        if object_name in message:
                            size_match = re.search(r"'key': '{}', 'size': (\d+)".format(object_name), message)
                            if size_match:
                                size = int(size_match.group(1))
                                log_event = {
                                    "object_name": object_name,
                                    "size_delta": -abs(size)
                                }
                                logger.info(f"Extracted size: {size}")
                            else:
                                logger.warning(f"Could not find size for object {object_name}")
                        
                except Exception as e:
                    logger.error(f"Error processing record: {e}")

            # export the log event
            if log_event:
                logger.info(json.dumps(log_event))

    return {
        'statusCode': 200,
        'body': 'Events processed successfully.'
    }
