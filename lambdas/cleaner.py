import boto3
import os

bucket_name = os.environ.get("BUCKET_NAME")
s3 = boto3.client("s3")

def lambda_handler(event, context):
    # find the metadata of all the objects in the target bucket
    response = s3.list_objects_v2(Bucket = bucket_name)
    contents = response.get('Contents', [])

    if not contents:
        print("Bucket is empty. No deletion processed.")
        return
    
    
    # find the largest object and delete it
    largest_obj = max(contents, key=lambda obj : obj['Size'])
    target_key = largest_obj['Key']
    target_size = largest_obj['Size']

    print(f"Deleting object {target_key} due to size limit.")

    s3.delete_object(Bucket = bucket_name, Key = target_key)

    print(f"Deleting object {target_key} of size {target_size} bytes.")

    return {
        'statusCode': 200,
        'body': f"Deleted {target_key} of size {target_size} bytes."
    }