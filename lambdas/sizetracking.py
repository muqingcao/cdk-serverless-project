import boto3
import time
import os
import json
from decimal import Decimal

s3 = boto3.client("s3")
dynamodb = boto3.resource('dynamodb')
table_name = os.environ.get("TABLE_NAME")
table = dynamodb.Table(table_name)
bucket_name = os.environ.get('BUCKET_NAME')

def lambda_handler(event, context):
    print(json.dumps(event))
    try:
        total_size = 0
        object_count = 0

        # use list_objects_v2 api (return the first 1000 objects in the bucket)
        paginator = s3.get_paginator("list_objects_v2")
        # use paginate method to deal with each page, and then each object in each page
        for page in paginator.paginate(Bucket = bucket_name):
            for object in page.get("Contents", []):
                total_size += object["Size"]
                object_count += 1

        # put the fields into the table
        timestamp = int(time.time())
        table.put_item(
            Item = {
                "BucketName": bucket_name,
                "Timestamp": Decimal(timestamp),
                "TotalSize": Decimal(total_size),
                "ObjectCount": Decimal(object_count),
            }
        )

        return {
            "statusCode": 200,
            "body": "The most recent size info has been successfully stored."
        }

    except Exception as e:
        print(f"Error: {str(e)}")
        return {
            "statusCode": 500,
            "body": "Failed to process bucket size update."
        }