import matplotlib.pyplot as plt
import boto3
import time
import io
import os
from datetime import datetime
import matplotlib.dates as mdates
from boto3.dynamodb.conditions import Key

s3 = boto3.client("s3")
dynamodb = boto3.resource('dynamodb')

bucket_name = os.environ.get("BUCKET_NAME")
plot_bucket_name = os.environ.get("PLOT_BUCKET_NAME")
table_name = os.environ.get("TABLE_NAME")
table = dynamodb.Table(table_name)

# Add a global index to find the max TotalSize
gsi_name = os.environ.get("MAX_SIZE_INDEX_NAME")


def lambda_handler(event, context):
    # Set the duration as 60 to provide enough time to record the data in the 60s
    end_time = int(time.time())
    start_time = end_time - 60

    # get the dataset between the last 60 seconds from db
    response = table.query(
        KeyConditionExpression =
        Key("BucketName").eq(bucket_name)
        & Key("Timestamp").between(start_time, end_time)
    )

    items = response["Items"]
    if not items:
        return {"statusCode": 200, "body": "No data in the past 60 seconds"}

    # sort the set of data points for plotting, and get the timestamp and size arr
    items.sort(key = lambda i : int(i["Timestamp"]))

    # calculate the arr for x and y axis
    timestamps = []
    sizes = []

    for item in items:
        ts = datetime.fromtimestamp(float(item['Timestamp']))  # turn timestamp to datetime object
        size = int(item['TotalSize'])  # Decimal -> int
        timestamps.append(ts)
        sizes.append(size)

    # get the historical max from the GSI
    max_response = table.query(
        IndexName = gsi_name,
        KeyConditionExpression = Key("BucketName").eq(bucket_name),
        ScanIndexForward = False,  # descending order by TotalSize
        Limit = 1  # only need the largest one
    )
    max_size = int(max_response["Items"][0]["TotalSize"]) if max_response["Items"] else 0

    # plotting
    plt.figure(figsize=(8, 6))
    plt.plot(timestamps, sizes, marker="o", label="Bucket Size")
    plt.axhline(y=max_size, linestyle='--', label=f"Max Size: {max_size}")
    plt.gca().xaxis.set_major_formatter(mdates.DateFormatter('%H:%M:%S'))

    plt.xlabel("Timestamp (seconds)")
    plt.ylabel("Size (bytes)")
    plt.title("Bucket Size in the Last 60 Seconds")
    plt.legend()

    # store the plot
    buffer = io.BytesIO()
    plt.savefig(buffer, format='png')
    buffer.seek(0)

    # upload to S3
    s3.put_object(
        Bucket = plot_bucket_name,
        Key = f"plot_{int(time.time())}.png",
        Body = buffer,
        ContentType = "image/png"
    )

    return {
        "statusCode": 200,
        "body": "Plot created and uploaded"
    }
